import assert from 'node:assert/strict';
import test from 'node:test';
import {
  readSupersededCurrentTaskId,
  SECTION_REVIEW_SUPERSEDED_CODE,
} from '../../shared/components/ops/sectionReviewSuperseded.ts';

// V3-495: a page left open on a replaced version moves to the current one.

test('property: moves only on the superseded refusal that names another task', () => {
  const codes = [SECTION_REVIEW_SUPERSEDED_CODE, 'VALIDATION_ERROR', undefined];
  const currents = ['task-9', 'task-1', '', null, undefined];
  for (const code of codes) {
    for (const current of currents) {
      const error = {
        code,
        message: code ? `${code}: task-1: a newer version…` : 'Something else',
        details: current === undefined ? undefined : { currentSectionReviewTaskId: current },
      };
      const expected = code === SECTION_REVIEW_SUPERSEDED_CODE && current === 'task-9' ? 'task-9' : null;
      assert.equal(readSupersededCurrentTaskId(error, 'task-1'), expected);
    }
  }
  assert.equal(readSupersededCurrentTaskId(null, 'task-1'), null);
  assert.equal(readSupersededCurrentTaskId(new Error('boom'), 'task-1'), null);
});
