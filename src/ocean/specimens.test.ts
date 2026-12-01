import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getMissionDebriefRank,
  getPressureStressState,
  getSpecimenById,
  getVisibleSpecimens,
  SPECIMENS,
  TOTAL_SPECIMENS,
} from './specimens';

test('SPECIMENS catalog contains exactly 12 unique specimens across all ocean zones', () => {
  assert.equal(TOTAL_SPECIMENS, 12);
  assert.equal(SPECIMENS.length, 12);
  const ids = new Set(SPECIMENS.map((s) => s.id));
  assert.equal(ids.size, 12);
});

test('getVisibleSpecimens surfaces appropriate creatures per ocean zone including Hadal Trench', () => {
  const surface = getVisibleSpecimens(60).map((s) => s.id);
  assert.ok(surface.includes('dolphin'));
  assert.ok(surface.includes('turtle'));
  assert.ok(!surface.includes('anglerfish'));

  const twilight = getVisibleSpecimens(380).map((s) => s.id);
  assert.ok(twilight.includes('manta'));
  assert.ok(twilight.includes('whale'));

  const midnight = getVisibleSpecimens(2400).map((s) => s.id);
  assert.ok(midnight.includes('squid'));
  assert.ok(midnight.includes('jellyfish'));
  assert.ok(midnight.includes('anglerfish'));

  const titanicDepth = getVisibleSpecimens(3800).map((s) => s.id);
  assert.ok(titanicDepth.includes('titanic'));

  const abyss = getVisibleSpecimens(5800).map((s) => s.id);
  assert.ok(abyss.includes('vent'));
  assert.ok(abyss.includes('dumbo'));

  const trench = getVisibleSpecimens(8100).map((s) => s.id);
  assert.ok(trench.includes('snailfish'));

  const floor = getVisibleSpecimens(10916).map((s) => s.id);
  assert.ok(floor.includes('trieste'));
});

test('getPressureStressState escalates cleanly below 6,000m', () => {
  const shallow = getPressureStressState(4500);
  assert.equal(shallow.level, 'nominal');
  assert.equal(shallow.stressRatio, 0);
  assert.equal(shallow.warningText, null);

  const elevated = getPressureStressState(7000);
  assert.equal(elevated.level, 'elevated');
  assert.ok(elevated.stressRatio > 0 && elevated.stressRatio < 1);
  assert.equal(elevated.warningText, 'HULL STRESS ELEVATED');

  const critical = getPressureStressState(11000);
  assert.equal(critical.level, 'critical');
  assert.equal(critical.stressRatio, 1);
  assert.equal(critical.warningText, 'PRESSURE WARNING: 1,100 ATM');
});

test('getMissionDebriefRank scales across 0 to 12 logged specimens', () => {
  assert.match(getMissionDebriefRank(0).rank, /Observer/i);
  assert.match(getMissionDebriefRank(3).rank, /Scout/i);
  assert.match(getMissionDebriefRank(7).rank, /Specialist/i);
  assert.match(getMissionDebriefRank(10).rank, /Researcher/i);
  assert.match(getMissionDebriefRank(12).rank, /Master/i);
});

test('every specimen in SPECIMENS can be retrieved by id', () => {
  for (const s of SPECIMENS) {
    assert.equal(getSpecimenById(s.id).name, s.name);
  }
});
