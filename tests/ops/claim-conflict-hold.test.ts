import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildClaimConflictHoldAnswer,
  claimConflictChoices,
  isClaimConflictHoldTask,
  readClaimConflictHoldModel,
  type ClaimConflictClaim,
  type ClaimDecision,
} from '../../shared/components/ops/claimConflictHold.ts';

// The client-claim conflict (backend V3-471): the task section selection
// raises when the client's claims contradict its website or Google listing.

const ALL_DECISIONS: ClaimDecision[] = ['use_client_answer', 'use_website', 'use_both', 'use_neither'];

const taskOf = (claimConflict: unknown, extra: Record<string, unknown> = {}) => ({
  failureMode: 'required_output_hold',
  questionPayload: {
    questionContext: {
      client_name: 'Example Co',
      output_id: 'client_claim_conflict:0123456789abcdef',
      diagnosis: 'Your intake answer: "More than 1,500 customers". Your website (example.com): "1.2k customers".',
      claim_conflict: claimConflict,
      ...extra,
    },
  },
});

const figureConflict = {
  conflict_kind: 'website_figure',
  website_url: 'example.com',
  claims: [
    { side: 'client', value: 'More than 1,500 customers' },
    { side: 'website', value: '1.2k customers' },
  ],
  listing_says: null,
};

/** What the kit would carry after a decision, from the backend's rule. */
const returned = (decision: ClaimDecision, claims: readonly ClaimConflictClaim[]) =>
  claims
    .filter(
      (claim) =>
        decision === 'use_both' ||
        (decision === 'use_client_answer' && claim.side === 'client') ||
        (decision === 'use_website' && claim.side === 'website'),
    )
    .map((claim) => claim.value)
    .join('|');

test('recognises only a required-output hold on a claim conflict', () => {
  assert.equal(isClaimConflictHoldTask(taskOf(figureConflict)), true);
  assert.equal(isClaimConflictHoldTask({ ...taskOf(figureConflict), failureMode: 'Required Output Hold' }), true);
  assert.equal(isClaimConflictHoldTask({ ...taskOf(figureConflict), failureMode: 'order_value_hold' }), false);
  assert.equal(
    isClaimConflictHoldTask({
      failureMode: 'required_output_hold',
      questionPayload: { questionContext: { output_id: 'paid_pilot_click_cost' } },
    }),
    false,
  );
});

test('shows each claim with who stated it, in camelCase or snake_case', () => {
  const model = readClaimConflictHoldModel(taskOf(figureConflict));
  assert.deepEqual(model?.claims, [
    { side: 'client', value: 'More than 1,500 customers', source: 'Intake answer' },
    { side: 'website', value: '1.2k customers', source: 'Website (example.com)' },
  ]);
  assert.equal(model?.clientName, 'Example Co');
  assert.deepEqual(
    model?.choices.map((choice) => choice.decision),
    ALL_DECISIONS,
  );
  const camel = readClaimConflictHoldModel({
    failureMode: 'required_output_hold',
    questionPayload: {
      questionContext: {
        outputId: 'client_claim_conflict:x',
        claimConflict: { websiteUrl: 'example.com', claims: figureConflict.claims, listingSays: null },
      },
    },
  });
  assert.deepEqual(camel?.claims, model?.claims);
});

test('a listing conflict shows what the listing says, and offers use it or keep it out', () => {
  const model = readClaimConflictHoldModel(
    taskOf({
      conflict_kind: 'listing_rating',
      website_url: 'example.com',
      claims: [{ side: 'client', value: '4.9 stars from 2,000 reviews' }],
      listing_says: 'the listing shows 4.1 stars from 212 reviews',
    }),
  );
  assert.equal(model?.listingSays, 'the listing shows 4.1 stars from 212 reviews');
  assert.deepEqual(
    model?.choices.map((choice) => choice.decision),
    ['use_client_answer', 'use_neither'],
  );
});

test('without the claims, the backend sentence is shown with every choice', () => {
  const model = readClaimConflictHoldModel(taskOf(undefined));
  assert.equal(model?.claims.length, 0);
  assert.match(model?.diagnosis ?? '', /Your intake answer/);
  assert.deepEqual(
    model?.choices.map((choice) => choice.decision),
    ALL_DECISIONS,
  );
  assert.equal(readClaimConflictHoldModel(taskOf(undefined, { diagnosis: '' })), null);
});

test('property: the choices offered are exactly the distinct outcomes, each a decision the backend takes', () => {
  // Every set of one to three claims, on either side.
  const sides: Array<'client' | 'website'> = ['client', 'website'];
  const sets: ClaimConflictClaim[][] = [];
  for (let size = 1; size <= 3; size += 1) {
    for (let mask = 0; mask < 1 << size; mask += 1) {
      sets.push(
        Array.from({ length: size }, (_, index) => ({
          side: sides[(mask >> index) & 1],
          value: `claim ${index}`,
          source: '',
        })),
      );
    }
  }
  for (const claims of sets) {
    const offered = claimConflictChoices(claims).map((choice) => choice.decision);
    for (const decision of offered) {
      assert.ok(ALL_DECISIONS.includes(decision));
    }
    // No two choices lead to the same kit, and no outcome is left out.
    const outcomes = offered.map((decision) => returned(decision, claims));
    assert.equal(new Set(outcomes).size, outcomes.length, JSON.stringify(claims));
    const possible = new Set(ALL_DECISIONS.map((decision) => returned(decision, claims)));
    assert.equal(outcomes.length, possible.size, JSON.stringify(claims));
  }
});

test('the answer needs an offered decision and a reason', () => {
  const choices = claimConflictChoices(figureConflict.claims as ClaimConflictClaim[]);
  assert.deepEqual(
    buildClaimConflictHoldAnswer({ decision: 'use_website', reason: ' Site updated last month. ', choices }),
    {
      answer: { decision: 'use_website', reason: 'Site updated last month.' },
    },
  );
  assert.ok('error' in buildClaimConflictHoldAnswer({ decision: null, reason: 'fine', choices }));
  assert.ok('error' in buildClaimConflictHoldAnswer({ decision: 'use_both', reason: 'ok', choices }));
  assert.ok('error' in buildClaimConflictHoldAnswer({ decision: 'use_both', reason: 'x'.repeat(1201), choices }));
  const listing = claimConflictChoices([{ side: 'client', value: 'a', source: '' }]);
  assert.ok('error' in buildClaimConflictHoldAnswer({ decision: 'use_website', reason: 'fine', choices: listing }));
});
