import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeMonthlyCapacity } from '../../shared/components/campaigns/wholeNumber.ts';

// V3-352: how many more orders a month the business can take on is a whole
// number, 'no limit', or not answered - never a guess.

test('every answer form maps to a number, no limit, or not answered', () => {
  const forms: Array<[unknown, number | 'no_limit' | null]> = [
    ['300', 300],
    ['1,200', 1200],
    [0, 0],
    ['no limit', 'no_limit'],
    ['No Limit', 'no_limit'],
    ['nolimit', 'no_limit'],
    ['no_limit', 'no_limit'],
    ['', null],
    ['lots', null],
    ['about 300', null],
    [-4, null],
    [null, null],
  ];
  for (const [given, expected] of forms) {
    assert.deepEqual({ given, out: normalizeMonthlyCapacity(given) }, { given, out: expected });
  }
});
