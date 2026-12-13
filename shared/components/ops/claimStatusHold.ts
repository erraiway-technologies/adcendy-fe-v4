/**
 * The claim-status hold (backend V3-451 step 5): the intake listed claims
 * under one question that mixed claims the client makes, claims to avoid and
 * disclaimers, so none is used. The reviewer gives each claim a status:
 *
 * - never_say: never made, in any copy;
 * - always_show: a disclaimer, shown on every landing page and in the
 *   Messaging Guide;
 * - with_proof: made only with the proof the client names - with no proof
 *   named it is not made.
 *
 * The claims come with the task (`unclassified_claims`). Pure: reads the
 * task detail and builds the answer the backend reads
 * (`readClaimStatusAnswersV2`): every claim with a status. Nothing defaults.
 * No imports, so `node --test` can run it directly.
 */

export const REQUIRED_OUTPUT_HOLD_FAILURE_MODE = 'required_output_hold';
export const CLAIM_STATUS_OUTPUT_PREFIX = 'client_claim_status:';
export const CLAIM_STATUS_TEXT_MAX_LENGTH = 300;
export const CLAIM_STATUS_NOTES_MAX_LENGTH = 1200;

export type ClaimStatus = 'never_say' | 'always_show' | 'with_proof';

export const CLAIM_STATUS_CHOICES: ReadonlyArray<{ status: ClaimStatus; label: string; description: string }> = [
  { status: 'never_say', label: 'Never say', description: 'Not made in any copy.' },
  {
    status: 'always_show',
    label: 'Always show',
    description: 'A disclaimer, shown on every landing page and in the Messaging Guide.',
  },
  {
    status: 'with_proof',
    label: 'Only with proof',
    description: 'Made only with the proof the client names. With no proof named, it is not made.',
  },
];

export type ClaimStatusHoldModel = {
  clientName: string | null;
  claims: string[];
  diagnosis: string | null;
};

export type ClaimStatusEntry = { status: ClaimStatus; proof?: string };

export type ClaimStatusHoldAnswer = {
  decision: 'classified';
  claims: Array<{ claim: string; status: ClaimStatus; proof?: string }>;
  reviewer_notes?: string;
};

function toRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function toText(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function field(record: Record<string, unknown>, camel: string, snake: string): unknown {
  return record[camel] ?? record[snake];
}

function questionContext(task: { questionPayload?: unknown }): Record<string, unknown> | null {
  const payload = toRecord(task.questionPayload);
  return payload ? toRecord(field(payload, 'questionContext', 'question_context')) : null;
}

/** A required-output hold asking for the status of the client's claims. */
export function isClaimStatusHoldTask(task: { failureMode?: unknown; questionPayload?: unknown }): boolean {
  const mode = toText(task.failureMode)
    ?.toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (mode !== REQUIRED_OUTPUT_HOLD_FAILURE_MODE) {
    return false;
  }
  const context = questionContext(task);
  const outputId = context ? toText(field(context, 'outputId', 'output_id')) : null;
  return outputId?.startsWith(CLAIM_STATUS_OUTPUT_PREFIX) ?? false;
}

/** The claims to classify, from the task detail. Null when it is not one. */
export function readClaimStatusHoldModel(task: {
  failureMode?: unknown;
  questionPayload?: unknown;
}): ClaimStatusHoldModel | null {
  if (!isClaimStatusHoldTask(task)) {
    return null;
  }
  const context = questionContext(task) ?? {};
  const raw = field(context, 'unclassifiedClaims', 'unclassified_claims');
  const claims = (Array.isArray(raw) ? raw : []).flatMap((entry) => {
    const text = toText(entry);
    return text ? [text] : [];
  });
  if (claims.length === 0) {
    return null;
  }
  const payload = toRecord(task.questionPayload) ?? {};
  return {
    clientName:
      toText(field(context, 'clientName', 'client_name')) ?? toText(field(payload, 'clientName', 'client_name')),
    claims,
    diagnosis: toText(context.diagnosis),
  };
}

/** The answer, or what is still missing. */
export function buildClaimStatusHoldAnswer(input: {
  model: ClaimStatusHoldModel;
  entries: Readonly<Record<string, ClaimStatusEntry | undefined>>;
  notes?: string;
}): { answer: ClaimStatusHoldAnswer } | { error: string } {
  const claims: ClaimStatusHoldAnswer['claims'] = [];
  for (const claim of input.model.claims) {
    const entry = input.entries[claim];
    if (!entry) {
      return { error: `Give "${claim}" a status.` };
    }
    const proof = entry.status === 'with_proof' ? toText(entry.proof) : null;
    if (proof && proof.length > CLAIM_STATUS_TEXT_MAX_LENGTH) {
      return { error: `The proof is limited to ${CLAIM_STATUS_TEXT_MAX_LENGTH} characters.` };
    }
    claims.push({ claim, status: entry.status, ...(proof ? { proof } : {}) });
  }
  const notes = toText(input.notes);
  if (notes && notes.length > CLAIM_STATUS_NOTES_MAX_LENGTH) {
    return { error: `Notes are limited to ${CLAIM_STATUS_NOTES_MAX_LENGTH} characters.` };
  }
  return { answer: { decision: 'classified', claims, ...(notes ? { reviewer_notes: notes } : {}) } };
}
