import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NARRATION_SEGMENTS,
  getNarrationSegment,
  getNextNarrationSegmentId,
  isValidNarrationSegmentId,
  selectNarrationSegmentForDepth,
} from './narration.ts';

test('selectNarrationSegmentForDepth maps every ocean zone and Titanic landmark cleanly', () => {
  assert.equal(selectNarrationSegmentForDepth(0), 'sunlight');
  assert.equal(selectNarrationSegmentForDepth(120), 'sunlight');
  assert.equal(selectNarrationSegmentForDepth(240), 'twilight');
  assert.equal(selectNarrationSegmentForDepth(1200), 'midnight');
  assert.equal(selectNarrationSegmentForDepth(3800), 'titanic');
  assert.equal(selectNarrationSegmentForDepth(4400), 'abyss');
  assert.equal(selectNarrationSegmentForDepth(11000), 'trench');
});

test('narration segments preserve sequential order for prefetching', () => {
  assert.equal(NARRATION_SEGMENTS.length, 6);
  assert.equal(getNextNarrationSegmentId('sunlight'), 'twilight');
  assert.equal(getNextNarrationSegmentId('midnight'), 'titanic');
  assert.equal(getNextNarrationSegmentId('trench'), null);
});

test('isValidNarrationSegmentId validates known IDs only', () => {
  assert.equal(isValidNarrationSegmentId('sunlight'), true);
  assert.equal(isValidNarrationSegmentId('titanic'), true);
  assert.equal(isValidNarrationSegmentId('unknown'), false);
  assert.equal(isValidNarrationSegmentId(42), false);
  assert.equal(getNarrationSegment('trench').sectionElementId, 'act-trench');
});
