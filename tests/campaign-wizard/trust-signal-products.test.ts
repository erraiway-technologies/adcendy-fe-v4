import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizeTrustSignalProducts,
  toggleTrustSignalProduct,
} from '../../shared/components/campaigns/trustSignalProducts.ts';

// V3-521: the products each trust signal is for, or all of them; a signal
// with no answer is sent as none, never as all.
const signals = ['306 ratings on Amazon.in', 'FSSAI licensed'];
const products = ['Brain Booster Spread', 'Magnesium Calming Oil'];

test('ticking builds the answer; unticking the last product removes it; all replaces products', () => {
  let list = toggleTrustSignalProduct([], signals[0], products[0], true);
  assert.deepEqual(list, [{ signal: signals[0], products: [products[0]] }]);
  list = toggleTrustSignalProduct(list, signals[1], 'all', true);
  assert.deepEqual(list[1], { signal: signals[1], products: [], allProducts: true });
  list = toggleTrustSignalProduct(list, signals[0], products[0], false);
  assert.deepEqual(list, [{ signal: signals[1], products: [], allProducts: true }]);
});

test('property: what is sent always names only signals and products still on the form', () => {
  const answers = [
    { signal: signals[0], products: [products[0], 'Removed product'] },
    { signal: 'Removed signal', products: [products[1]] },
    { signal: signals[1], products: [], allProducts: true },
    { signal: signals[0], products: [products[1]] },
  ];
  const out = normalizeTrustSignalProducts(answers, signals, products);
  assert.deepEqual(out, [
    { signal: signals[0], products: [products[0]] },
    { signal: signals[1], products: [], allProducts: true },
  ]);
  for (const entry of out) {
    assert.ok(signals.includes(entry.signal));
    assert.ok(entry.products.every((product) => products.includes(product)));
  }
  assert.deepEqual(normalizeTrustSignalProducts('junk', signals, products), []);
  assert.deepEqual(normalizeTrustSignalProducts(answers, signals, null).length, 2);
});
