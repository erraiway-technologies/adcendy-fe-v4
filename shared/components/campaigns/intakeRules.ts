/**
 * Bundle O (wizard review 2026-12-31): which questions the wizard asks, read
 * from what the backend serves so the wizard and the intake follow one rule.
 * Each function mirrors the backend reader named beside it; the cases are in
 * tests/campaign-wizard/intake-rules.test.ts.
 */

export type QuestionGroup = 'purchase' | 'lead' | 'booking';

const ALL_GROUPS: QuestionGroup[] = ['purchase', 'lead', 'booking'];

/** 'bookAppointment', 'book-appointment' and 'book_appointment' read alike. */
export function snakeToken(value: unknown): string {
  return typeof value === 'string'
    ? value
        .trim()
        .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .toLowerCase()
    : '';
}

/**
 * V3-685 (backend `questionGroupsForPathV2`): the questions a conversion path
 * asks. No path yet asks every group; a path the served table does not name
 * asks the purchase and enquiry sets, as "Other" does.
 */
export function questionGroupsForPath(
  path: string | null | undefined,
  served: Record<string, QuestionGroup[]> | undefined,
): QuestionGroup[] {
  const token = snakeToken(path);
  if (!token) return ALL_GROUPS;
  return served?.[token] ?? ['purchase', 'lead'];
}

/**
 * V3-680 (backend `listExistsV2`): a list exists when its size is given and
 * is not one of the sizes that mean there is none. "Don't know" keeps it.
 */
export function listExists(size: string | null | undefined, noListSizes: readonly string[] | undefined): boolean {
  const token = typeof size === 'string' ? size.trim().toLowerCase() : '';
  return token !== '' && !(noListSizes ?? ['none']).includes(token);
}

/**
 * V3-687 (backend `deriveSellsViaV2`): whether the ranked sales channels
 * settle how the business sells. Not settled when a channel's kind is
 * unknown, or when no listed channel sells (an own website that takes no
 * orders is no sales channel).
 */
export function sellsViaSettled(input: {
  channels: readonly string[];
  categoryOf: (channel: string) => string | undefined;
  routeKinds: Record<string, string> | undefined;
  websiteTakesOrders?: string | null;
}): boolean {
  if (!input.routeKinds) return true;
  let sells = false;
  for (const channel of input.channels) {
    const kind = input.routeKinds[input.categoryOf(channel) ?? channel];
    if (!kind) return false;
    if (kind === 'own_site' && snakeToken(input.websiteTakesOrders) === 'info_only') continue;
    sells = true;
  }
  return sells;
}

/** V3-686 (backend `childrenAudienceUnflaggedV2`): ages include under 18, flags lack children. */
export function childrenAudienceUnflagged(
  ageRanges: readonly string[] | undefined,
  flags: readonly string[] | undefined,
): boolean {
  const ages = (ageRanges ?? []).map(snakeToken);
  const flagTokens = (flags ?? []).map(snakeToken);
  return ages.includes('under_18') && !flagTokens.includes('children_minors');
}

/** V3-674: the sales channel answer from before the own shop / wholesale split. */
export const UNSPLIT_RETAIL_CHANNEL = 'retail_store';
