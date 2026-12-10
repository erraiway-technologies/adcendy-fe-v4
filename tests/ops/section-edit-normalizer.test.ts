import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeSectionEditResult, normalizeSectionReviewDetail } from '../../shared/types/opsV2.ts';

// V3-482: the section review detail says what the reviewer can edit and what
// holds approval; an edit answers saved (with the new task) or refused (with
// the lines it touched).

test('the detail carries the edit state as the backend sends it', () => {
  const detail = normalizeSectionReviewDetail({
    id: 'task-1',
    status: 'PENDING_REVIEW',
    sectionContent: 'Intro.\n| row | 1 |',
    sectionEdit: {
      editable: true,
      handEditAvailable: true,
      lockedLines: ['| row | 1 |', 7],
      heldFailures: [{ code: 'word_count_exceeds_maximum', message: 'Cut 20 words.' }, { code: 'x' }],
    },
  });
  assert.deepEqual(detail.sectionEdit, {
    editable: true,
    handEditAvailable: true,
    handEditUnavailableReason: null,
    lockedLines: ['| row | 1 |'],
    heldFailures: [
      { code: 'word_count_exceeds_maximum', message: 'Cut 20 words.' },
      { code: 'x', message: null },
    ],
  });
});

test('a version whose line record is stale carries the reason no hand edit is offered', () => {
  const detail = normalizeSectionReviewDetail({
    id: 'task-1',
    status: 'PENDING_REVIEW',
    sectionEdit: {
      editable: true,
      handEditAvailable: false,
      handEditUnavailableReason: 'This version of the section was changed after the parts were recorded.',
      lockedLines: [],
      heldFailures: [],
    },
  });
  assert.equal(detail.sectionEdit?.handEditAvailable, false);
  assert.equal(
    detail.sectionEdit?.handEditUnavailableReason,
    'This version of the section was changed after the parts were recorded.',
  );
});

test('a detail from before the edit state has none', () => {
  assert.equal(normalizeSectionReviewDetail({ id: 'task-1', status: 'PENDING_REVIEW' }).sectionEdit, null);
});

test('a saved edit names the new review task and its failures', () => {
  assert.deepEqual(
    normalizeSectionEditResult({
      status: 'saved',
      sectionReviewTaskId: 'task-2',
      hardFailures: [{ code: 'reviewer_edit_banned_term', message: 'Reword it.' }],
    }),
    {
      status: 'saved',
      sectionReviewTaskId: 'task-2',
      hardFailures: [{ code: 'reviewer_edit_banned_term', message: 'Reword it.' }],
    },
  );
});

test('a refused edit lists why and the lines it touched', () => {
  assert.deepEqual(
    normalizeSectionEditResult({
      status: 'refused',
      refusals: [{ code: 'hand_edit_changes_code_written_lines', message: 'Locked.', lines: ['| row | 1 |'] }],
    }),
    {
      status: 'refused',
      refusals: [{ code: 'hand_edit_changes_code_written_lines', message: 'Locked.', lines: ['| row | 1 |'] }],
    },
  );
});
