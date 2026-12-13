/**
 * V3-495: an action on a section review left open on a replaced version is
 * refused (SECTION_REVIEW_TASK_SUPERSEDED_V2), and the refusal names the
 * section's current task. The page moves there instead of staying on the old
 * version with an error. Pure, no imports, so `node --test` can run it.
 */

export const SECTION_REVIEW_SUPERSEDED_CODE = 'SECTION_REVIEW_TASK_SUPERSEDED_V2';

/**
 * The current task to open, from a refused action's error: its id when the
 * refusal is the superseded one and names a task other than this page's,
 * else null (the section is being written again, or another error).
 */
export function readSupersededCurrentTaskId(error: unknown, openTaskId: string): string | null {
  if (!error || typeof error !== 'object') {
    return null;
  }
  const record = error as { code?: unknown; message?: unknown; details?: unknown };
  const superseded =
    record.code === SECTION_REVIEW_SUPERSEDED_CODE ||
    (typeof record.message === 'string' && record.message.startsWith(`${SECTION_REVIEW_SUPERSEDED_CODE}:`));
  if (!superseded) {
    return null;
  }
  const details =
    record.details && typeof record.details === 'object' ? (record.details as Record<string, unknown>) : {};
  const current = details.currentSectionReviewTaskId;
  return typeof current === 'string' && current.trim() && current !== openTaskId ? current.trim() : null;
}
