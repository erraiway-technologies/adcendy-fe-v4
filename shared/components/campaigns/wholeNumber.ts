/** Step 20: a whole number of customers, or null; never a guess. */
export function normalizeWholeNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value >= 0 ? value : null;
  }
  if (typeof value !== 'string') return null;
  const text = value.trim().replace(/,/g, '');
  return /^\d+$/.test(text) ? Number(text) : null;
}

/**
 * V3-352: how many more customers or orders a month the business can serve -
 * a whole number, or 'no limit' (any spacing or case) as 'no_limit'. Anything
 * else is no answer, never a guess.
 */
export function normalizeMonthlyCapacity(value: unknown): number | 'no_limit' | null {
  if (value === 'no_limit') return 'no_limit';
  if (typeof value === 'string' && /^no[\s_-]*limit$/i.test(value.trim())) return 'no_limit';
  return normalizeWholeNumber(value);
}
