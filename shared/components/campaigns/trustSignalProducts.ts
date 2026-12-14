/**
 * V3-521 (backend): for each trust signal - a review or rating count, a
 * licence - the products it is for, or all of them. '306 ratings on
 * Amazon.in' named no product and printed on every product page. A signal
 * with no answer stays off product pages; nothing here guesses one.
 *
 * Pure, no imports, so `node --test` can run it directly.
 */
export type TrustSignalProducts = {
  signal: string;
  products: string[];
  allProducts?: boolean;
};

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);

/** The answers that still fit the signals and products on the form. */
export function normalizeTrustSignalProducts(
  value: unknown,
  signals: readonly string[],
  /** Null: keep every product named (the form filters; the API layer passes). */
  products: readonly string[] | null,
): TrustSignalProducts[] {
  const signalSet = new Set(signals.map((entry) => entry.trim()));
  const productSet = products ? new Set(products.map((entry) => entry.trim())) : null;
  const out: TrustSignalProducts[] = [];
  for (const entry of Array.isArray(value) ? value : []) {
    const record = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
    const signal = text(record.signal);
    if (!signal || !signalSet.has(signal) || out.some((item) => item.signal === signal)) continue;
    if (record.allProducts === true) {
      out.push({ signal, products: [], allProducts: true });
      continue;
    }
    const chosen = (Array.isArray(record.products) ? record.products : [])
      .map(text)
      .filter((product): product is string => product !== null && (productSet === null || productSet.has(product)));
    if (chosen.length > 0) out.push({ signal, products: [...new Set(chosen)] });
  }
  return out;
}

/** The answers with one product (or 'all') ticked or unticked for a signal. */
export function toggleTrustSignalProduct(
  list: readonly TrustSignalProducts[],
  signal: string,
  product: string | 'all',
  checked: boolean,
): TrustSignalProducts[] {
  const current = list.find((entry) => entry.signal === signal) ?? { signal, products: [] };
  const next: TrustSignalProducts =
    product === 'all'
      ? checked
        ? { signal, products: [], allProducts: true }
        : { signal, products: [] }
      : {
          signal,
          products: checked
            ? [...new Set([...current.products, product])]
            : current.products.filter((entry) => entry !== product),
        };
  const rest = list.filter((entry) => entry.signal !== signal);
  return next.allProducts || next.products.length > 0 ? [...rest, next] : rest;
}
