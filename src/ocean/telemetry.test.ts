import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clamp,
  computeTelemetry,
  depthToProgress,
  interpolateOceanColors,
  MAX_DEPTH_METERS,
  progressToDepth,
} from './telemetry';

test('progressToDepth and depthToProgress are exact inverses across boundary milestones', () => {
  const milestones = [0, 0.17, 0.35, 0.54, 0.58, 0.77, 1.0];
  for (const p of milestones) {
    const depth = progressToDepth(p);
    const roundTrip = depthToProgress(depth);
    assert.ok(Math.abs(roundTrip - p) < 1e-6);
  }
});

test('progressToDepth clamps out-of-range inputs', () => {
  assert.equal(progressToDepth(-0.5), 0);
  assert.equal(progressToDepth(1.5), MAX_DEPTH_METERS);
  assert.equal(clamp(12, 0, 10), 10);
});

test('computeTelemetry returns calibrated values at surface and Challenger Deep', () => {
  const surface = computeTelemetry(0);
  assert.equal(surface.depthMeters, 0);
  assert.equal(surface.pressureAtm, 1);
  assert.equal(surface.waterTempC, 26);
  assert.equal(surface.sunlightPct, 100);
  assert.equal(surface.activeChapterId, 'sunlight');

  const bottom = computeTelemetry(11000);
  assert.equal(bottom.depthMeters, 11000);
  assert.equal(bottom.pressureAtm, 1100);
  assert.equal(bottom.waterTempC, 1);
  assert.equal(bottom.sunlightPct, 0);
  assert.equal(bottom.activeChapterId, 'trench');
});

test('computeTelemetry transitions cleanly across zones and activates spotlight below 1000m', () => {
  const twilight = computeTelemetry(300);
  assert.equal(twilight.activeChapterId, 'twilight');
  assert.equal(twilight.spotlightIntensity, 0);

  const titanic = computeTelemetry(3800);
  assert.equal(titanic.activeChapterId, 'midnight');
  assert.equal(titanic.nearTitanic, true);
  assert.equal(titanic.spotlightIntensity, 1);
});

test('interpolateOceanColors stays within valid 0..255 RGB bounds', () => {
  for (const d of [0, 250, 1000, 4000, 8000, 11000]) {
    const pal = interpolateOceanColors(d);
    for (const c of [pal.top, pal.mid, pal.bottom]) {
      assert.ok(c.r >= 0 && c.r <= 255);
      assert.ok(c.g >= 0 && c.g <= 255);
      assert.ok(c.b >= 0 && c.b <= 255);
    }
  }
});
