'use client';

import { Checkbox } from '@/components/ui/checkbox';
import { toggleTrustSignalProduct, type TrustSignalProducts } from './trustSignalProducts';

/**
 * V3-521: which products each trust signal is for. Asked only where there is
 * more than one product - with one, every signal is about it.
 */
export function TrustSignalProductsField({
  signals,
  products,
  value,
  onChange,
}: {
  signals: string[];
  products: string[];
  value: TrustSignalProducts[];
  onChange: (next: TrustSignalProducts[]) => void;
}) {
  if (signals.length === 0 || products.length < 2) return null;
  return (
    <div className="space-y-3" data-testid="trust-signal-products">
      <div className="space-y-1">
        <p className="text-sm font-medium text-foreground/90">Which products is each one for?</p>
        <p className="text-xs text-muted-foreground">
          A review count or a licence goes only on the pages of the products it is for. Leave one unticked and it stays
          off product pages.
        </p>
      </div>
      {signals.map((signal, signalIndex) => {
        const answer = value.find((entry) => entry.signal === signal);
        const all = answer?.allProducts === true;
        const boxes: Array<{ key: string; label: string; checked: boolean; product: string | 'all' }> = [
          { key: 'all', label: 'All products', checked: all, product: 'all' },
          ...products.map((product, productIndex) => ({
            key: `p${productIndex}`,
            label: product,
            checked: !all && (answer?.products ?? []).includes(product),
            product,
          })),
        ];
        return (
          <div key={signal} className="space-y-2 rounded-2xl border border-border/80 bg-card/95 p-4">
            <p className="text-sm text-foreground/90">{signal}</p>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {boxes.map((box) => {
                const id = `trust-signal-${signalIndex}-${box.key}`;
                return (
                  <div key={box.key} className="flex items-center gap-2">
                    <Checkbox
                      id={id}
                      data-testid={id}
                      checked={box.checked}
                      disabled={all && box.product !== 'all'}
                      onCheckedChange={(next) =>
                        onChange(toggleTrustSignalProduct(value, signal, box.product, next === true))
                      }
                    />
                    <label htmlFor={id} className="cursor-pointer text-sm text-foreground/80">
                      {box.label}
                    </label>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
