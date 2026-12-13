import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCredentialScopeHoldAnswer,
  readCredentialScopeHoldModel,
  type CredentialScopeChoice,
} from '../../shared/components/ops/credentialScopeHold.ts';
import {
  buildClaimStatusHoldAnswer,
  CLAIM_STATUS_CHOICES,
  readClaimStatusHoldModel,
  type ClaimStatusEntry,
} from '../../shared/components/ops/claimStatusHold.ts';

// V3-496: the credential-scope and claim-status holds had no form; the
// reviewer edited JSON. The forms build the answers the backend checks.

const holdTask = (context: Record<string, unknown>) => ({
  failureMode: 'required_output_hold',
  questionPayload: { questionContext: { clientName: 'iYurved', ...context } },
});

const credentialTask = holdTask({
  outputId: 'credential_scope:fd8a0a2c',
  credentials: ['FSSAI licensed', 'ISO 22000 certified'],
  offerings: ['Brain Booster Spread', 'Magnesium Calming Oil', 'Prebiotic Gut Drink'],
});

test('reads the credential-scope hold, and no other hold', () => {
  const model = readCredentialScopeHoldModel(credentialTask);
  assert.deepEqual(model?.credentials, ['FSSAI licensed', 'ISO 22000 certified']);
  assert.equal(readCredentialScopeHoldModel(holdTask({ outputId: 'client_claim_status:x' })), null);
  assert.equal(readCredentialScopeHoldModel({ ...credentialTask, failureMode: 'business_profile_hold' }), null);
});

test('property: an answer is built only when every credential has a choice, with listed products only', () => {
  const model = readCredentialScopeHoldModel(credentialTask)!;
  const options: Array<CredentialScopeChoice | undefined> = [
    undefined,
    { kind: 'all' },
    { kind: 'none' },
    { kind: 'some', covers: ['Brain Booster Spread'] },
    { kind: 'some', covers: [] },
    { kind: 'some', covers: ['Not a product'] },
  ];
  for (const first of options) {
    for (const second of options) {
      const built = buildCredentialScopeHoldAnswer({
        model,
        choices: { 'FSSAI licensed': first, 'ISO 22000 certified': second },
      });
      const valid = (choice?: CredentialScopeChoice) =>
        choice !== undefined &&
        (choice.kind !== 'some' || choice.covers.some((product) => model.offerings.includes(product)));
      assert.equal('answer' in built, valid(first) && valid(second));
      if ('answer' in built) {
        assert.equal(built.answer.decision, 'scoped');
        assert.equal(built.answer.credentials.length, 2);
        for (const entry of built.answer.credentials) {
          for (const product of entry.covers) assert.ok(model.offerings.includes(product));
          if (entry.covers_all) assert.deepEqual(entry.covers, []);
        }
      }
    }
  }
});

const claimTask = holdTask({
  outputId: 'client_claim_status:8e51',
  unclassifiedClaims: ['Improves focus', 'Backed by research'],
});

test('property: an answer is built only when every claim has a status; proof only with proof', () => {
  const model = readClaimStatusHoldModel(claimTask)!;
  assert.deepEqual(model.claims, ['Improves focus', 'Backed by research']);
  const options: Array<ClaimStatusEntry | undefined> = [
    undefined,
    ...CLAIM_STATUS_CHOICES.map((choice) => ({ status: choice.status, proof: 'A study' })),
    { status: 'with_proof' },
  ];
  for (const first of options) {
    for (const second of options) {
      const built = buildClaimStatusHoldAnswer({
        model,
        entries: { 'Improves focus': first, 'Backed by research': second },
      });
      assert.equal('answer' in built, first !== undefined && second !== undefined);
      if ('answer' in built) {
        assert.equal(built.answer.decision, 'classified');
        for (const entry of built.answer.claims) {
          if (entry.status !== 'with_proof') assert.equal(entry.proof, undefined);
        }
      }
    }
  }
});
