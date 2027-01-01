import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { routeQuestionsFor } from '../../shared/components/campaigns/routeQuestions.ts';

// Found in Bundle O (2026-12-31): the wizard sent the V3-672 route answers,
// but the adapter's save and read builders list their fields by hand and had
// none of them, so the answers never reached the backend and a reopened draft
// lost them. Property: for each of the seven steps, every answer the modal
// sends is saved by the adapter, and every answer the adapter saves is read
// back; and every field of the wizard's form schemas is saved by one step.

const modal = readFileSync(
  new URL('../../shared/components/campaigns/CampaignWizardModal.tsx', import.meta.url),
  'utf8',
);
const adapter = readFileSync(new URL('../../shared/api/real/wizard.real.ts', import.meta.url), 'utf8');
const schemas = readFileSync(new URL('../../shared/schemas/wizard.ts', import.meta.url), 'utf8');

/** The keys of the object literal that follows `start`, at `indent` spaces. */
function keysAfter(source: string, start: string, indent: number, literal?: string): Set<string> {
  const at = source.indexOf(start);
  const from = literal ? source.indexOf(literal, at) : at;
  assert.ok(at >= 0 && from >= 0, `${start} not found; the source layout changed`);
  const lines = source.slice(from).split('\n').slice(1);
  const keys = new Set<string>();
  const pad = ' '.repeat(indent);
  for (const line of lines) {
    if (line.startsWith(' '.repeat(indent - 2) + '}')) break;
    const match = new RegExp(`^${pad}(\\w+)(?::|,$)`).exec(line);
    if (match) keys.add(match[1]);
  }
  return keys;
}

// The route answers the modal spreads into the step 4 payload.
const routeKeys = Object.keys(
  routeQuestionsFor(
    [{ channel: 'own_website' }, { channel: 'whatsapp' }],
    [
      { value: 'own_website', category: 'website' },
      { value: 'whatsapp', category: 'messaging' },
    ],
    { websiteTakesOrders: 'yes', chatClose: 'no', planChannels: ['own_website'] },
  ),
);

// Answers that are not round-tripped on purpose, each with its reason.
const WRITE_ONLY = new Map<string, string>([
  // Step 3: languages are no longer asked; research runs in English.
  ['language', 'derived on save'],
  ['reportLanguage', 'derived on save'],
  // Step 7: the draft version travels with the save and is read from the state.
  ['version', 'read from the state, not the step'],
]);

// Form fields the adapter does not send, each with its reason.
const NOT_SENT = new Map<string, string>([
  // v3: the backend derives the business model from the business shape.
  ['businessModel', 'derived by the backend'],
  // The older name of productsServices, sent only when the backend rejects the new one.
  ['productOrService', 'legacy alias, sent on the fallback save'],
]);

const schemaKeys = (step: number) => keysAfter(schemas, `export const step${step}Schema = z.object({`, 2);
const savedByStep = (step: number) =>
  step === 1
    ? keysAfter(adapter, 'const applyPatch = async', 6, 'await applyPatch(1, {')
    : step === 7
      ? keysAfter(adapter, 'function buildStep7PayloadFromGoals(', 4, 'return stripUndefined({')
      : keysAfter(adapter, `function buildStep${step}Payload(`, 4, 'return stripUndefined({');

const steps: Array<{ step: number; sent: () => Set<string>; read: string; readIndent?: number }> = [
  // Step 1 sends its form as it is.
  { step: 1, sent: () => schemaKeys(1), read: "if (stepKey === 'STEP_1') {" },
  // The step 2 form also holds the channel answers, which step 4 saves.
  {
    step: 2,
    sent: () => {
      const channels = savedByStep(4);
      return new Set([...schemaKeys(2)].filter((key) => !channels.has(key) && !NOT_SENT.has(key)));
    },
    read: "if (stepKey === 'STEP_2') {",
  },
  {
    step: 3,
    sent: () => keysAfter(modal, 'const buildAudienceStepPayload = ', 4),
    read: "if (stepKey === 'STEP_3') {",
  },
  {
    step: 4,
    sent: () => new Set([...keysAfter(modal, 'const buildChannelsStepPayload = ', 4), ...routeKeys]),
    read: "if (stepKey === 'STEP_4') {",
  },
  {
    step: 6,
    sent: () => keysAfter(modal, 'const buildEconomicsStepPayload = ', 4),
    read: "if (stepKey === 'STEP_6') {",
  },
  {
    step: 5,
    sent: () => keysAfter(modal, 'const buildGoalsStepPayload = ', 6, 'return {'),
    read: "if (stepKey === 'STEP_5') {",
  },
  // Step 7 is the confirmations; the read is the builder's last branch.
  { step: 7, sent: () => new Set(), read: '  return stripUndefined({\n    confirmFocus', readIndent: 4 },
];

for (const { step, sent: sentKeys, read, readIndent } of steps) {
  test(`step ${step}: every answer the wizard sends is saved and read back`, () => {
    const sent = sentKeys();
    const saved = savedByStep(step);
    const readBack = keysAfter(adapter, read, readIndent ?? 6);
    assert.ok(
      (step === 7 || sent.size > 5) && saved.size > 5 && readBack.size > 5,
      'read too few keys; the source layout changed',
    );
    assert.deepEqual(
      [...sent].filter((key) => !saved.has(key)),
      [],
      'sent by the wizard, dropped by the adapter on save',
    );
    assert.deepEqual(
      [...saved].filter((key) => !readBack.has(key) && !WRITE_ONLY.has(key)),
      [],
      'saved by the adapter, not read back into a reopened draft',
    );
  });
}

test('every field of the wizard forms is saved by one of the seven steps', () => {
  const saved = new Set([1, 2, 3, 4, 5, 6, 7].flatMap((step) => [...savedByStep(step)]));
  for (const step of [1, 2, 3, 4]) {
    const fields = schemaKeys(step);
    assert.ok(fields.size > 5, `step${step}Schema: read too few keys; the source layout changed`);
    assert.deepEqual(
      [...fields].filter((key) => !saved.has(key) && !NOT_SENT.has(key)),
      [],
      `step${step}Schema fields the adapter never saves`,
    );
  }
});
