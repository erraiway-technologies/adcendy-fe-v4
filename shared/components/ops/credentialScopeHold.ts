/**
 * The credential-scope hold (backend V3-481 g): the client gave a licence or
 * certificate without saying which of its products it covers, so no copy
 * about a product can cite it. The reviewer says, for each credential, which
 * products it covers - every product, some, or none named.
 *
 * The credentials and the products come with the task (`credentials` and
 * `offerings` in the question context). Pure: reads the task detail and
 * builds the answer the backend checks (`credentialScopeAnswerProblemsV2`):
 * every credential asked about, products only from the task's list. Nothing
 * defaults - a credential with no choice made cannot be sent. No imports, so
 * `node --test` can run it directly.
 */

export const REQUIRED_OUTPUT_HOLD_FAILURE_MODE = 'required_output_hold';
export const CREDENTIAL_SCOPE_OUTPUT_PREFIX = 'credential_scope:';
export const CREDENTIAL_SCOPE_NOTES_MAX_LENGTH = 1200;

export type CredentialScopeHoldModel = {
  clientName: string | null;
  credentials: string[];
  offerings: string[];
  diagnosis: string | null;
};

/** One credential's choice: every product, these products, or none named. */
export type CredentialScopeChoice = { kind: 'all' } | { kind: 'some'; covers: string[] } | { kind: 'none' };

export type CredentialScopeHoldAnswer = {
  decision: 'scoped';
  credentials: Array<{ credential: string; covers: string[]; covers_all?: true }>;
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

function texts(value: unknown): string[] {
  return (Array.isArray(value) ? value : []).flatMap((entry) => {
    const text = toText(entry);
    return text ? [text] : [];
  });
}

function questionContext(task: { questionPayload?: unknown }): Record<string, unknown> | null {
  const payload = toRecord(task.questionPayload);
  return payload ? toRecord(field(payload, 'questionContext', 'question_context')) : null;
}

/** A required-output hold asking which products a credential covers. */
export function isCredentialScopeHoldTask(task: { failureMode?: unknown; questionPayload?: unknown }): boolean {
  const mode = toText(task.failureMode)
    ?.toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (mode !== REQUIRED_OUTPUT_HOLD_FAILURE_MODE) {
    return false;
  }
  const context = questionContext(task);
  const outputId = context ? toText(field(context, 'outputId', 'output_id')) : null;
  return outputId?.startsWith(CREDENTIAL_SCOPE_OUTPUT_PREFIX) ?? false;
}

/** The credentials and products, from the task detail. Null when it is not one. */
export function readCredentialScopeHoldModel(task: {
  failureMode?: unknown;
  questionPayload?: unknown;
}): CredentialScopeHoldModel | null {
  if (!isCredentialScopeHoldTask(task)) {
    return null;
  }
  const context = questionContext(task) ?? {};
  const credentials = texts(context.credentials);
  if (credentials.length === 0) {
    return null;
  }
  const payload = toRecord(task.questionPayload) ?? {};
  return {
    clientName:
      toText(field(context, 'clientName', 'client_name')) ?? toText(field(payload, 'clientName', 'client_name')),
    credentials,
    offerings: texts(context.offerings),
    diagnosis: toText(context.diagnosis),
  };
}

/** The answer, or what is still missing. */
export function buildCredentialScopeHoldAnswer(input: {
  model: CredentialScopeHoldModel;
  choices: Readonly<Record<string, CredentialScopeChoice | undefined>>;
  notes?: string;
}): { answer: CredentialScopeHoldAnswer } | { error: string } {
  const listed = new Set(input.model.offerings);
  const credentials: CredentialScopeHoldAnswer['credentials'] = [];
  for (const credential of input.model.credentials) {
    const choice = input.choices[credential];
    if (!choice) {
      return { error: `Say which products "${credential}" covers.` };
    }
    if (choice.kind === 'all') {
      credentials.push({ credential, covers: [], covers_all: true });
    } else if (choice.kind === 'none') {
      credentials.push({ credential, covers: [] });
    } else {
      const covers = [...new Set(choice.covers)].filter((product) => listed.has(product));
      if (covers.length === 0) {
        return { error: `Tick the products "${credential}" covers, or choose "No named product".` };
      }
      credentials.push({ credential, covers });
    }
  }
  const notes = toText(input.notes);
  if (notes && notes.length > CREDENTIAL_SCOPE_NOTES_MAX_LENGTH) {
    return { error: `Notes are limited to ${CREDENTIAL_SCOPE_NOTES_MAX_LENGTH} characters.` };
  }
  return {
    answer: { decision: 'scoped', credentials, ...(notes ? { reviewer_notes: notes } : {}) },
  };
}
