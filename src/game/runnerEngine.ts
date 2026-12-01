import { clamp, lerp } from '../ocean/telemetry';

export type RunnerPhase = 'title' | 'playing' | 'paused' | 'gameover';
export type RunnerLane = 0 | 1 | 2;
export type ObstacleKind = 'mine' | 'whale' | 'rock' | 'geyser';
export type PickupKind = 'pearl' | 'shield' | 'turbo';

export const LANE_Y_NORMS: readonly [number, number, number] = [0.28, 0.51, 0.74];
export const SUB_X_NORM = 0.21;
export const SONAR_COOLDOWN_SECONDS = 3.5;
export const TURBO_DURATION_SECONDS = 2.8;
export const RUNNER_BEST_STORAGE_KEY = 'deep_sea_abyssal_runner_best_v1';

export interface RunnerObstacle {
  id: number;
  kind: ObstacleKind;
  lane: RunnerLane;
  xNorm: number; // 1.12 -> -0.15
  yNorm: number;
  speedMult: number;
  phase: number;
  telegraphTimer: number; // for rushing whale & erupting geyser
  cleared: boolean;
}

export interface RunnerPickup {
  id: number;
  kind: PickupKind;
  lane: RunnerLane;
  xNorm: number;
  yNorm: number;
  phase: number;
  collected: boolean;
}

export type RunnerSoundEvent =
  | { type: 'pearl'; xNorm: number; yNorm: number }
  | { type: 'shield'; xNorm: number; yNorm: number }
  | { type: 'turbo'; xNorm: number; yNorm: number }
  | { type: 'sonar'; xNorm: number; yNorm: number }
  | { type: 'destroy'; xNorm: number; yNorm: number }
  | { type: 'shieldBreak'; xNorm: number; yNorm: number }
  | { type: 'crash'; xNorm: number; yNorm: number };

export interface RunnerState {
  phase: RunnerPhase;
  elapsed: number;
  depthMeters: number;
  distanceScore: number;
  bonusScore: number;
  score: number;
  bestScore: number;
  isNewRecord: boolean;
  pearlsCollected: number;
  lane: RunnerLane;
  subYNorm: number;
  subTilt: number;
  shields: number;
  turboTimer: number;
  boostTimer: number;
  sonarCooldown: number;
  sonarWaveTimer: number;
  invulnTimer: number;
  hitstopTimer: number;
  shakeTrauma: number;
  spawnTimer: number;
  pickupTimer: number;
  nextEntityId: number;
  obstacles: RunnerObstacle[];
  pickups: RunnerPickup[];
}

export function getRunnerZoneLabel(depthMeters: number): string {
  if (depthMeters >= 6000) return 'Hadal Trench';
  if (depthMeters >= 4000) return 'Abyssal Lava Vents';
  if (depthMeters >= 1000) return 'Bioluminescent Midnight';
  if (depthMeters >= 200) return 'Cobalt Twilight';
  return 'Sunlit Shallows';
}

export function createRunnerState(bestScore = 0, phase: RunnerPhase = 'title'): RunnerState {
  return {
    phase,
    elapsed: 0,
    depthMeters: 0,
    distanceScore: 0,
    bonusScore: 0,
    score: 0,
    bestScore: Math.max(0, Math.round(bestScore)),
    isNewRecord: false,
    pearlsCollected: 0,
    lane: 1,
    subYNorm: LANE_Y_NORMS[1],
    subTilt: 0,
    shields: 0,
    turboTimer: 0,
    boostTimer: 0,
    sonarCooldown: 0,
    sonarWaveTimer: 0,
    invulnTimer: 0,
    hitstopTimer: 0,
    shakeTrauma: 0,
    spawnTimer: 1.5, // Safe opening grace window
    pickupTimer: 0.75,
    nextEntityId: 1,
    obstacles: [],
    pickups: [],
  };
}

export function startRunnerRun(state: RunnerState): RunnerState {
  const best = Math.max(state.bestScore, state.score);
  const fresh = createRunnerState(best, 'playing');
  return fresh;
}

export function moveRunnerLane(state: RunnerState, delta: -1 | 1): void {
  if (state.phase !== 'playing') return;
  const next = clamp(state.lane + delta, 0, 2) as RunnerLane;
  state.lane = next;
}

export function setRunnerLane(state: RunnerState, lane: RunnerLane): void {
  if (state.phase !== 'playing') return;
  state.lane = clamp(lane, 0, 2) as RunnerLane;
}

export function triggerRunnerSonarBoost(
  state: RunnerState,
  events: RunnerSoundEvent[]
): boolean {
  if (state.phase !== 'playing' || state.sonarCooldown > 0) {
    return false;
  }

  state.sonarCooldown = SONAR_COOLDOWN_SECONDS;
  state.sonarWaveTimer = 0.85;
  state.boostTimer = 0.85;
  events.push({ type: 'sonar', xNorm: SUB_X_NORM, yNorm: state.subYNorm });

  // Vaporize nearby mines in front of the sub inside the sonar blast radius
  for (const obs of state.obstacles) {
    if (obs.cleared) continue;
    const dx = obs.xNorm - SUB_X_NORM;
    if (dx > -0.05 && dx < 0.44 && obs.kind === 'mine') {
      obs.cleared = true;
      state.bonusScore += 75;
      events.push({ type: 'destroy', xNorm: obs.xNorm, yNorm: obs.yNorm });
    }
  }

  state.score = Math.round(state.distanceScore + state.bonusScore);
  return true;
}

export function getRunnerSpeedNorm(state: RunnerState): number {
  const depthFactor = clamp(state.depthMeters / 11000, 0, 1.35);
  const timeFactor = clamp(state.elapsed / 95, 0, 0.45);
  const base = 0.42 + depthFactor * 0.34 + timeFactor * 0.16;
  if (state.turboTimer > 0) return base + 0.38;
  if (state.boostTimer > 0) return base + 0.18;
  return base;
}

function spawnWave(state: RunnerState, rng: () => number): void {
  const d = state.depthMeters;
  // Choose obstacle pool based on depth
  const kinds: ObstacleKind[] = ['mine', 'rock'];
  if (d >= 180) kinds.push('whale');
  if (d >= 1200 || state.elapsed >= 12) kinds.push('geyser');

  const count = d > 1800 && rng() < clamp((d - 1400) / 7000, 0.15, 0.55) ? 2 : 1;
  const usedLanes = new Set<RunnerLane>();

  for (let i = 0; i < count; i++) {
    let lane = Math.floor(rng() * 3) as RunnerLane;
    if (usedLanes.has(lane)) {
      lane = ((lane + 1) % 3) as RunnerLane;
    }
    usedLanes.add(lane);

    const kind = kinds[Math.floor(rng() * kinds.length)];
    let finalLane = lane;
    if (kind === 'geyser') {
      finalLane = rng() < 0.65 ? 2 : 1;
    } else if (kind === 'rock' && lane === 1) {
      finalLane = rng() < 0.5 ? 0 : 2;
    }

    const obs: RunnerObstacle = {
      id: state.nextEntityId++,
      kind,
      lane: finalLane,
      xNorm: 1.08 + i * 0.12,
      yNorm: LANE_Y_NORMS[finalLane],
      speedMult: kind === 'whale' ? 1.42 : kind === 'mine' ? 0.96 : 1.0,
      phase: rng() * Math.PI * 2,
      telegraphTimer: kind === 'whale' ? 0.48 : kind === 'geyser' ? 0.42 : 0,
      cleared: false,
    };
    state.obstacles.push(obs);
  }
}

function spawnPickup(state: RunnerState, rng: () => number): void {
  const lane = Math.floor(rng() * 3) as RunnerLane;
  const roll = rng();
  let kind: PickupKind = 'pearl';
  if (roll > 0.88 && state.shields < 2) {
    kind = 'shield';
  } else if (roll > 0.77 && state.turboTimer <= 0) {
    kind = 'turbo';
  }

  state.pickups.push({
    id: state.nextEntityId++,
    kind,
    lane,
    xNorm: 1.08,
    yNorm: LANE_Y_NORMS[lane],
    phase: rng() * Math.PI * 2,
    collected: false,
  });
}

export function stepRunner(
  state: RunnerState,
  rawDt: number,
  rng: () => number = Math.random
): RunnerSoundEvent[] {
  const events: RunnerSoundEvent[] = [];
  const dt = Math.min(0.05, Math.max(0, rawDt));

  // Decay visual trauma even during hitstop/gameover
  state.shakeTrauma = Math.max(0, state.shakeTrauma - dt * 2.2);

  if (state.phase !== 'playing') {
    return events;
  }

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return events;
  }

  state.elapsed += dt;
  if (state.turboTimer > 0) state.turboTimer = Math.max(0, state.turboTimer - dt);
  if (state.boostTimer > 0) state.boostTimer = Math.max(0, state.boostTimer - dt);
  if (state.sonarCooldown > 0) state.sonarCooldown = Math.max(0, state.sonarCooldown - dt);
  if (state.sonarWaveTimer > 0) state.sonarWaveTimer = Math.max(0, state.sonarWaveTimer - dt);
  if (state.invulnTimer > 0) state.invulnTimer = Math.max(0, state.invulnTimer - dt);

  const speedNorm = getRunnerSpeedNorm(state);
  const depthClimb = (75 + speedNorm * 145) * dt;
  state.depthMeters += depthClimb;
  state.distanceScore += depthClimb * 1.15;

  // Smooth lane interpolation & submarine pitch tilt
  const targetY = LANE_Y_NORMS[state.lane];
  const prevY = state.subYNorm;
  const laneLerp = 1 - Math.exp(-17 * dt);
  state.subYNorm = lerp(state.subYNorm, targetY, laneLerp);
  const vy = (state.subYNorm - prevY) / Math.max(0.001, dt);
  state.subTilt = clamp(vy * 0.24, -0.34, 0.34);

  // Spawning obstacles & collectibles
  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0) {
    spawnWave(state, rng);
    const difficulty = clamp(state.depthMeters / 9500, 0, 1);
    state.spawnTimer = lerp(1.5, 0.64, difficulty) + rng() * 0.25;
  }

  state.pickupTimer -= dt;
  if (state.pickupTimer <= 0) {
    spawnPickup(state, rng);
    state.pickupTimer = 0.72 + rng() * 0.65;
  }

  // Advance pickups & collect
  for (const p of state.pickups) {
    if (p.collected) continue;
    p.xNorm -= speedNorm * dt;
    const dx = Math.abs(p.xNorm - SUB_X_NORM);
    const dy = Math.abs(p.yNorm - state.subYNorm);
    if (dx < 0.068 && dy < 0.115) {
      p.collected = true;
      if (p.kind === 'pearl') {
        state.pearlsCollected += 1;
        state.bonusScore += 100;
        state.sonarCooldown = Math.max(0, state.sonarCooldown - 0.55);
        events.push({ type: 'pearl', xNorm: p.xNorm, yNorm: p.yNorm });
      } else if (p.kind === 'shield') {
        state.shields = Math.min(2, state.shields + 1);
        state.bonusScore += 50;
        events.push({ type: 'shield', xNorm: p.xNorm, yNorm: p.yNorm });
      } else if (p.kind === 'turbo') {
        state.turboTimer = TURBO_DURATION_SECONDS;
        state.bonusScore += 250;
        events.push({ type: 'turbo', xNorm: p.xNorm, yNorm: p.yNorm });
      }
    }
  }

  // Advance obstacles & check collisions
  for (const obs of state.obstacles) {
    if (obs.cleared) continue;

    if (obs.telegraphTimer > 0) {
      obs.telegraphTimer = Math.max(0, obs.telegraphTimer - dt);
      // Wait briefly at right edge during whale/geyser telegraph before surging
      if (obs.kind === 'whale') {
        obs.xNorm = lerp(obs.xNorm, 0.96, 1 - Math.exp(-8 * dt));
      } else {
        obs.xNorm -= speedNorm * 0.65 * dt;
      }
    } else {
      obs.xNorm -= speedNorm * obs.speedMult * dt;
    }

    if (obs.kind === 'mine') {
      obs.yNorm = LANE_Y_NORMS[obs.lane] + Math.sin(state.elapsed * 3.2 + obs.phase) * 0.028;
    }

    const dx = Math.abs(obs.xNorm - SUB_X_NORM);
    const dy = Math.abs(obs.yNorm - state.subYNorm);
    const hitW = obs.kind === 'whale' ? 0.078 : 0.056;
    const hitH = obs.kind === 'rock' || obs.kind === 'geyser' ? 0.115 : 0.092;

    if (dx < hitW && dy < hitH) {
      if (state.turboTimer > 0 || state.boostTimer > 0) {
        obs.cleared = true;
        state.bonusScore += 75;
        state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.35);
        events.push({ type: 'destroy', xNorm: obs.xNorm, yNorm: obs.yNorm });
      } else if (state.invulnTimer > 0) {
        // Post-shield grace frames
      } else if (state.shields > 0) {
        state.shields -= 1;
        state.invulnTimer = 1.1;
        state.hitstopTimer = 0.045;
        state.shakeTrauma = 0.72;
        obs.cleared = true;
        events.push({ type: 'shieldBreak', xNorm: SUB_X_NORM, yNorm: state.subYNorm });
      } else {
        state.phase = 'gameover';
        state.hitstopTimer = 0.06;
        state.shakeTrauma = 1.0;
        events.push({ type: 'crash', xNorm: SUB_X_NORM, yNorm: state.subYNorm });
        break;
      }
    }
  }

  // Prune off-screen entities
  state.obstacles = state.obstacles.filter((o) => !o.cleared && o.xNorm > -0.18);
  state.pickups = state.pickups.filter((p) => !p.collected && p.xNorm > -0.15);

  // Finalize integer score & high score tracking
  state.score = Math.round(state.distanceScore + state.bonusScore);
  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    state.isNewRecord = true;
  }

  return events;
}
