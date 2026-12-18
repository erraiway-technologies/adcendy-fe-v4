import assert from 'node:assert/strict';
import test from 'node:test';

import { normalizeSectionEvidencePanel, normalizeSectionReviewDetail } from '../../shared/types/opsV2.ts';

// V3-549: the evidence panel reaches the page as the API gives it.
test('reads the evidence panel and drops malformed entries', () => {
  const panel = normalizeSectionEvidencePanel({
    groups: [
      { title: 'What the client told us: intake facts', items: [{ label: 'Monthly orders', value: '90000' }, { label: 1 }], more: 0 },
      { items: [] },
    ],
    figuresNotFound: ['₹33,000', 7],
  });
  assert.deepEqual(panel, {
    groups: [{ title: 'What the client told us: intake facts', items: [{ label: 'Monthly orders', value: '90000' }], more: 0 }],
    figuresNotFound: ['₹33,000'],
  });
});

test('a detail without evidence has none; with it, carries it', () => {
  assert.equal(normalizeSectionReviewDetail({ id: 't1', status: 'PENDING_REVIEW' }).evidence, null);
  assert.deepEqual(
    normalizeSectionReviewDetail({ id: 't1', status: 'PENDING_REVIEW', evidence: { groups: [], figuresNotFound: [] } }).evidence,
    { groups: [], figuresNotFound: [] },
  );
});
