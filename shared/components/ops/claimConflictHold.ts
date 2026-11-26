/**
 * The client-claim conflict (backend V3-471). A claim the client made - on
 * the intake or on its website - is contradicted by its website or its
 * Google listing, so it is kept out of the plan and the kit. The run waits
 * at section selection; the reviewer chooses which statement the kit uses,
 * both, or neither, with the reason.
 *
 * The claims and who stated them come with the task (`claim_conflict` in the
 * question context): this file keeps no rule of its own beyond which choices
 * mean something for the claims shown. Pure: reads the task detail and
 * builds the answer the template's answer schema validates. No imports, so
 * `node --test` can run it directly.
 */

export const REQUIRED_OUTPUT_HOLD_FAILURE_MODE = 'required_output_hold';
export const CLAIM_CONFLICT_OUTPUT_PREFIX = 'client_claim_conflict:';

/** The answer schema's limits. */
export const CLAIM_CONFLICT_REASON_MIN_LENGTH = 3;
export const CLAIM_CONFLICT_TEXT_MAX_LENGTH = 1200;

export type ClaimDecision = 'use_client_answer' | 'use_website' | 'use_both' | 'use_neither';

export type ClaimConflictClaim = {
  side: 'client' | 'website';
  value: string;
  /** Where it was stated, as the reviewer reads it. */
  source: string;
};

export type ClaimConflictChoice = {
  decision: ClaimDecision;
  label: string;
  description: string;
};

export type ClaimConflictHoldModel = {
  clientName: string | null;
  claims: ClaimConflictClaim[];
  /** What the Google listing says, for a claim the listing contradicts. */
  listingSays: string | null;
  /** The backend's own sentence, shown when the claims are not sent. */
  diagnosis: string | null;
  choices: ClaimConflictChoice[];
};

export type ClaimConflictHoldAnswer = { decision: ClaimDecision; reason: string };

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

/** A field under its camelCase name, as the task detail sends it, else snake_case. */
function field(record: Record<string, unknown>, camel: string, snake: string): unknown {
  return record[camel] ?? record[snake];
}

function normalizeMode(value: unknown): string | null {
  const text = toText(value);
  return text ? text.toLowerCase().replace(/[\s-]+/g, '_') : null;
}

function questionContext(task: { questionPayload?: unknown }): Record<string, unknown> | null {
  const payload = toRecord(task.questionPayload);
  return payload ? toRecord(field(payload, 'questionContext', 'question_context')) : null;
}

/** A required-output hold whose output is a conflict of client claims. */
export function isClaimConflictHoldTask(task: { failureMode?: unknown; questionPayload?: unknown }): boolean {
  if (normalizeMode(task.failureMode) !== REQUIRED_OUTPUT_HOLD_FAILURE_MODE) {
    return false;
  }
  const context = questionContext(task);
  const outputId = context ? toText(field(context, 'outputId', 'output_id')) : null;
  return outputId?.startsWith(CLAIM_CONFLICT_OUTPUT_PREFIX) ?? false;
}

const BOTH_SIDES_CHOICES: ClaimConflictChoice[] = [
  {
    decision: 'use_client_answer',
    label: 'Use the intake answer',
    description: 'The website is out of date. The intake answer goes into the plan and the kit.',
  },
  {
    decision: 'use_website',
    label: "Use the website's",
    description: "The intake answer is out of date. The website's statement goes into the plan and the kit.",
  },
  {
    decision: 'use_both',
    label: 'Both are true',
    description: 'They count different things, such as one market and every market. Both go in.',
  },
  {
    decision: 'use_neither',
    label: 'Use neither',
    description: 'Keep both out until the client confirms. The kit asks the client.',
  },
];

/**
 * The choices that mean something for these claims. When every claim was
 * stated by one side (a claim the listing contradicts), choosing the other
 * side is the same as choosing neither, and both the same as that side: the
 * choice is to use it or keep it out.
 */
export function claimConflictChoices(claims: readonly ClaimConflictClaim[]): ClaimConflictChoice[] {
  const sides = new Set(claims.map((claim) => claim.side));
  if (sides.size !== 1) {
    return BOTH_SIDES_CHOICES;
  }
  const side = claims[0].side;
  return [
    {
      decision: side === 'client' ? 'use_client_answer' : 'use_website',
      label: 'Use it',
      description:
        'The claim is right: the listing is out of date, or counts something else. It goes into the plan and the kit.',
    },
    {
      decision: 'use_neither',
      label: 'Keep it out',
      description: 'Keep it out until the client confirms. The kit asks the client.',
    },
  ];
}

/** What is in conflict, from the task detail. Null when the task is not one. */
export function readClaimConflictHoldModel(task: {
  failureMode?: unknown;
  questionPayload?: unknown;
}): ClaimConflictHoldModel | null {
  if (!isClaimConflictHoldTask(task)) {
    return null;
  }
  const context = questionContext(task) ?? {};
  const conflict = toRecord(field(context, 'claimConflict', 'claim_conflict')) ?? {};
  const websiteUrl = toText(field(conflict, 'websiteUrl', 'website_url'));
  const rawClaims = field(conflict, 'claims', 'claims');
  const claims = (Array.isArray(rawClaims) ? rawClaims : []).flatMap((entry): ClaimConflictClaim[] => {
    const record = toRecord(entry);
    const value = record ? toText(record.value) : null;
    const side = record?.side === 'client' || record?.side === 'website' ? record.side : null;
    if (!value || !side) {
      return [];
    }
    const source = side === 'client' ? 'Intake answer' : websiteUrl ? `Website (${websiteUrl})` : 'Website';
    return [{ side, value, source }];
  });
  const diagnosis = toText(context.diagnosis);
  if (claims.length === 0 && !diagnosis) {
    return null;
  }
  const payload = toRecord(task.questionPayload) ?? {};
  return {
    clientName:
      toText(field(payload, 'clientName', 'client_name')) ?? toText(field(context, 'clientName', 'client_name')),
    claims,
    listingSays: toText(field(conflict, 'listingSays', 'listing_says')),
    diagnosis,
    // Without the claims, which sides stated them is unknown: every choice.
    choices: claims.length > 0 ? claimConflictChoices(claims) : BOTH_SIDES_CHOICES,
  };
}

/** The answer, or the reason it cannot be sent yet: a decision and a reason. */
export function buildClaimConflictHoldAnswer(input: {
  decision: ClaimDecision | null;
  reason?: string;
  choices: readonly ClaimConflictChoice[];
}): { answer: ClaimConflictHoldAnswer } | { error: string } {
  if (!input.decision || !input.choices.some((choice) => choice.decision === input.decision)) {
    return { error: 'Choose which statement the kit uses.' };
  }
  const reason = toText(input.reason);
  if (!reason || reason.length < CLAIM_CONFLICT_REASON_MIN_LENGTH) {
    return { error: 'Give the reason, and where it comes from (the client, the site, the listing).' };
  }
  if (reason.length > CLAIM_CONFLICT_TEXT_MAX_LENGTH) {
    return { error: `The reason is limited to ${CLAIM_CONFLICT_TEXT_MAX_LENGTH} characters.` };
  }
  return { answer: { decision: input.decision, reason } };
}
