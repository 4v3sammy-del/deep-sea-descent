import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createRunnerState,
  LANE_Y_NORMS,
  moveRunnerLane,
  SONAR_COOLDOWN_SECONDS,
  startRunnerRun,
  stepRunner,
  SUB_X_NORM,
  triggerRunnerSonarBoost,
  type RunnerSoundEvent,
} from './runnerEngine';

test('runner survives opening seconds with zero input and climbs depth smoothly', () => {
  const state = startRunnerRun(createRunnerState(500));
  assert.equal(state.phase, 'playing');

  for (let i = 0; i < 60; i++) {
    stepRunner(state, 1 / 60, () => 0.5);
  }

  assert.equal(state.phase, 'playing');
  assert.ok(state.depthMeters > 100);
  assert.ok(state.score > 100);
});

test('moveRunnerLane clamps cleanly to lanes 0..2', () => {
  const state = startRunnerRun(createRunnerState());
  assert.equal(state.lane, 1);
  moveRunnerLane(state, -1);
  assert.equal(state.lane, 0);
  moveRunnerLane(state, -1);
  assert.equal(state.lane, 0);
  moveRunnerLane(state, 1);
  moveRunnerLane(state, 1);
  moveRunnerLane(state, 1);
  assert.equal(state.lane, 2);
});

test('collectibles grant +100 pearl score, shield stock, and turbo hydro-jet dash', () => {
  const state = startRunnerRun(createRunnerState());
  state.pickups.push(
    { id: 1, kind: 'pearl', lane: 1, xNorm: SUB_X_NORM, yNorm: LANE_Y_NORMS[1], phase: 0, collected: false },
    { id: 2, kind: 'shield', lane: 1, xNorm: SUB_X_NORM, yNorm: LANE_Y_NORMS[1], phase: 0, collected: false },
    { id: 3, kind: 'turbo', lane: 1, xNorm: SUB_X_NORM, yNorm: LANE_Y_NORMS[1], phase: 0, collected: false }
  );

  const events = stepRunner(state, 0.016, () => 0.5);
  assert.equal(state.pearlsCollected, 1);
  assert.equal(state.shields, 1);
  assert.ok(state.turboTimer > 2.5);
  assert.ok(state.bonusScore >= 400);
  assert.ok(events.some((e) => e.type === 'pearl'));
  assert.ok(events.some((e) => e.type === 'shield'));
  assert.ok(events.some((e) => e.type === 'turbo'));
});

test('shield absorbs 1 collision while unshielded collision triggers gameover and updates bestScore', () => {
  const state = startRunnerRun(createRunnerState(100));
  state.shields = 1;
  state.bonusScore = 300;
  state.obstacles.push({
    id: 10,
    kind: 'mine',
    lane: 1,
    xNorm: SUB_X_NORM,
    yNorm: LANE_Y_NORMS[1],
    speedMult: 1,
    phase: 0,
    telegraphTimer: 0,
    cleared: false,
  });

  const eventsA = stepRunner(state, 0.016, () => 0.5);
  assert.equal(state.phase, 'playing');
  assert.equal(state.shields, 0);
  assert.ok(state.invulnTimer > 0.5);
  assert.ok(eventsA.some((e) => e.type === 'shieldBreak'));

  // Clear invulnerability and hit a second obstacle -> gameover
  state.invulnTimer = 0;
  state.hitstopTimer = 0;
  state.obstacles.push({
    id: 11,
    kind: 'rock',
    lane: 1,
    xNorm: SUB_X_NORM,
    yNorm: LANE_Y_NORMS[1],
    speedMult: 1,
    phase: 0,
    telegraphTimer: 0,
    cleared: false,
  });

  const eventsB = stepRunner(state, 0.016, () => 0.5);
  assert.equal(state.phase, 'gameover');
  assert.ok(state.bestScore >= 300);
  assert.equal(state.isNewRecord, true);
  assert.ok(eventsB.some((e) => e.type === 'crash'));
});

test('triggerRunnerSonarBoost fires shockwave, clears nearby mines, and enforces cooldown', () => {
  const state = startRunnerRun(createRunnerState());
  state.obstacles.push({
    id: 21,
    kind: 'mine',
    lane: 0,
    xNorm: SUB_X_NORM + 0.25,
    yNorm: LANE_Y_NORMS[0],
    speedMult: 1,
    phase: 0,
    telegraphTimer: 0,
    cleared: false,
  });

  const events: RunnerSoundEvent[] = [];
  const fired = triggerRunnerSonarBoost(state, events);
  assert.equal(fired, true);
  assert.equal(state.sonarCooldown, SONAR_COOLDOWN_SECONDS);
  assert.equal(state.obstacles[0].cleared, true);
  assert.equal(state.bonusScore, 75);
  assert.ok(events.some((e) => e.type === 'sonar'));
  assert.ok(events.some((e) => e.type === 'destroy'));

  // Second immediate press rejected while cooling down
  assert.equal(triggerRunnerSonarBoost(state, events), false);
});
