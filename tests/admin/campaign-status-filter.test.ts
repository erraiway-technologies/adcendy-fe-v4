import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// Operator 2026-12-19: All campaigns filters by several statuses at once.

test('the list sends several statuses as one comma-separated value, deduplicated', () => {
  const real = readFileSync('shared/api/real/adminReview.real.ts', 'utf8');
  assert.match(real, /status: \[\.\.\.new Set\(statuses\)\]\.join\(','\)/);
});

test('the page toggles statuses in and out, and none picked lists every status', () => {
  const page = readFileSync('app/(app)/app/admin/campaigns/page.tsx', 'utf8');
  assert.match(page, /statuses: statuses\.length > 0 \? statuses : undefined/);
  assert.match(page, /aria-pressed=\{on\}/);
  assert.match(page, /current\.includes\(value\) \? current\.filter/);
  assert.doesNotMatch(page, /<SelectItem value="ALL">/);
});
