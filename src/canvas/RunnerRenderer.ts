import type { SonarAudioEngine } from '../audio/sonarAudio';
import {
  createRunnerState,
  getRunnerSpeedNorm,
  getRunnerZoneLabel,
  LANE_Y_NORMS,
  moveRunnerLane,
  RUNNER_BEST_STORAGE_KEY,
  setRunnerLane,
  SONAR_COOLDOWN_SECONDS,
  startRunnerRun,
  stepRunner,
  SUB_X_NORM,
  triggerRunnerSonarBoost,
  TURBO_DURATION_SECONDS,
  type RunnerLane,
  type RunnerObstacle,
  type RunnerPhase,
  type RunnerPickup,
  type RunnerSoundEvent,
  type RunnerState,
} from '../game/runnerEngine';
import {
  clamp,
  interpolateOceanColors,
  lerp,
  rgbString,
  smoothstep,
} from '../ocean/telemetry';

export interface RunnerHudSnapshot {
  phase: RunnerPhase;
  score: number;
  bestScore: number;
  isNewRecord: boolean;
  depthMeters: number;
  zoneLabel: string;
  pearlsCollected: number;
  shields: number;
  turboRatio: number;
  sonarChargeRatio: number;
  sonarReady: boolean;
}

interface DriftMote {
  x: number;
  y: number;
  r: number;
  speedMult: number;
}

interface BurstParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
  color: string;
}

function readStoredBestScore(): number {
  try {
    const raw = window.localStorage.getItem(RUNNER_BEST_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeStoredBestScore(best: number): void {
  try {
    window.localStorage.setItem(RUNNER_BEST_STORAGE_KEY, String(Math.round(best)));
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}

export class RunnerRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private audio: SonarAudioEngine | null = null;
  private onHudUpdate: ((snapshot: RunnerHudSnapshot) => void) | null = null;

  private width = 1440;
  private height = 900;
  private dpr = 1;

  private state: RunnerState;
  private rafId: number | null = null;
  private paceTimerId: number | null = null;
  private rafScheduledAt = 0;
  private softwarePacedFrames = 0;
  private startTime = performance.now();
  private lastTime = performance.now();
  private lastHudNotifyAt = 0;
  private lastPersistedBest = 0;

  private readonly motes: DriftMote[] = [];
  private readonly burstPool: BurstParticle[] = [];
  private readonly soundEvents: RunnerSoundEvent[] = [];

  private readonly isSoftwareRenderer = RunnerRenderer.detectSoftwareRenderer();

  private static detectSoftwareRenderer(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl =
        probe.getContext('webgl') ||
        (probe.getContext('experimental-webgl') as WebGLRenderingContext | null);
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = ext
        ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
        : String(gl.getParameter(gl.RENDERER) || '');
      return /SwiftShader|llvmpipe|Software|Basic Render|Mesa OffScreen/i.test(renderer);
    } catch {
      return false;
    }
  }

  constructor(
    canvas: HTMLCanvasElement,
    options: {
      autostart?: boolean;
      audio?: SonarAudioEngine | null;
      onHudUpdate?: (snapshot: RunnerHudSnapshot) => void;
    } = {}
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Could not acquire 2D canvas context');
    }
    this.ctx = context;
    this.audio = options.audio ?? null;
    this.onHudUpdate = options.onHudUpdate ?? null;

    const storedBest = readStoredBestScore();
    this.lastPersistedBest = storedBest;
    this.state = createRunnerState(storedBest, options.autostart ? 'playing' : 'title');

    for (let i = 0; i < 42; i++) {
      this.motes.push({
        x: Math.random(),
        y: Math.random(),
        r: 1 + Math.random() * 2.2,
        speedMult: 0.45 + Math.random() * 0.85,
      });
    }

    for (let i = 0; i < 48; i++) {
      this.burstPool.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        r: 2,
        life: 0,
        maxLife: 0.4,
        color: '#22d3ee',
      });
    }

    this.resize();
    this.syncBodyState();
    this.emitHudSnapshot(true);
  }

  public setAudioEngine(audio: SonarAudioEngine | null): void {
    this.audio = audio;
  }

  public setOnHudUpdate(cb: ((snapshot: RunnerHudSnapshot) => void) | null): void {
    this.onHudUpdate = cb;
    this.emitHudSnapshot(true);
  }

  public resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  public getHudSnapshot(): RunnerHudSnapshot {
    const s = this.state;
    return {
      phase: s.phase,
      score: s.score,
      bestScore: s.bestScore,
      isNewRecord: s.isNewRecord,
      depthMeters: Math.round(s.depthMeters),
      zoneLabel: getRunnerZoneLabel(s.depthMeters),
      pearlsCollected: s.pearlsCollected,
      shields: s.shields,
      turboRatio: clamp(s.turboTimer / TURBO_DURATION_SECONDS, 0, 1),
      sonarChargeRatio: clamp(1 - s.sonarCooldown / SONAR_COOLDOWN_SECONDS, 0, 1),
      sonarReady: s.sonarCooldown <= 0,
    };
  }

  private syncBodyState(): void {
    document.body.dataset.state = this.state.phase;
  }

  private emitHudSnapshot(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudNotifyAt < 75) return;
    this.lastHudNotifyAt = now;
    this.onHudUpdate?.(this.getHudSnapshot());
  }

  public launchRun(): void {
    this.state = startRunnerRun(this.state);
    for (const p of this.burstPool) p.active = false;
    this.syncBodyState();
    this.emitHudSnapshot(true);
    this.audio?.triggerSonarPulse(1.12);
  }

  public togglePause(): void {
    if (this.state.phase === 'playing') {
      this.state.phase = 'paused';
      this.audio?.setRunnerEngine(false, 0, false);
      this.syncBodyState();
      this.emitHudSnapshot(true);
    } else if (this.state.phase === 'paused') {
      this.state.phase = 'playing';
      this.lastTime = performance.now();
      this.syncBodyState();
      this.emitHudSnapshot(true);
    }
  }

  public moveLane(delta: -1 | 1): void {
    moveRunnerLane(this.state, delta);
  }

  public setLane(lane: RunnerLane): void {
    setRunnerLane(this.state, lane);
  }

  public triggerSonarBoost(): boolean {
    this.soundEvents.length = 0;
    const triggered = triggerRunnerSonarBoost(this.state, this.soundEvents);
    if (triggered) {
      this.processSoundEvents(this.soundEvents);
      this.emitHudSnapshot(true);
    }
    return triggered;
  }

  private spawnBurst(xNorm: number, yNorm: number, color: string, count: number): void {
    let spawned = 0;
    const cx = xNorm * this.width;
    const cy = yNorm * this.height;
    for (let i = 0; i < this.burstPool.length && spawned < count; i++) {
      const p = this.burstPool[i];
      if (p.active) continue;
      const angle = (Math.PI * 2 * spawned) / count + (Math.random() - 0.5) * 0.45;
      const speed = 90 + Math.random() * 190;
      p.active = true;
      p.x = cx;
      p.y = cy;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.r = 2 + Math.random() * 3.2;
      p.life = 0;
      p.maxLife = 0.28 + Math.random() * 0.28;
      p.color = color;
      spawned += 1;
    }
  }

  private processSoundEvents(events: RunnerSoundEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'pearl') {
        this.audio?.triggerPearlChime();
        this.spawnBurst(ev.xNorm, ev.yNorm, '#67e8f9', 7);
      } else if (ev.type === 'shield') {
        this.audio?.triggerShieldPickup();
        this.spawnBurst(ev.xNorm, ev.yNorm, '#38bdf8', 9);
      } else if (ev.type === 'turbo') {
        this.audio?.triggerTurboBoost();
        this.spawnBurst(ev.xNorm, ev.yNorm, '#fbbf24', 10);
      } else if (ev.type === 'sonar') {
        this.audio?.triggerSonarPulse(1.08);
      } else if (ev.type === 'destroy') {
        this.spawnBurst(ev.xNorm, ev.yNorm, '#22d3ee', 9);
      } else if (ev.type === 'shieldBreak') {
        this.audio?.triggerShieldBreak();
        this.spawnBurst(ev.xNorm, ev.yNorm, '#7dd3fc', 12);
      } else if (ev.type === 'crash') {
        this.audio?.triggerExplosion();
        this.audio?.setRunnerEngine(false, 0, false);
        this.spawnBurst(ev.xNorm, ev.yNorm, '#fb7185', 14);
      }
    }
  }

  public start(): void {
    if (this.rafId !== null || this.paceTimerId !== null) return;
    this.lastTime = performance.now();

    const loop = (now: number) => {
      this.rafId = null;
      const frameStart = performance.now();
      const rafLag = this.rafScheduledAt > 0 ? frameStart - this.rafScheduledAt : 16;
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      const elapsed = (now - this.startTime) / 1000;

      const prevPhase = this.state.phase;
      const events = stepRunner(this.state, dt);
      if (events.length > 0) {
        this.processSoundEvents(events);
      }

      if (this.state.bestScore > this.lastPersistedBest) {
        this.lastPersistedBest = this.state.bestScore;
        writeStoredBestScore(this.state.bestScore);
      }

      if (this.state.phase !== prevPhase) {
        this.syncBodyState();
        this.emitHudSnapshot(true);
      } else {
        this.emitHudSnapshot(false);
      }

      const speedNorm = getRunnerSpeedNorm(this.state);
      this.audio?.setRunnerEngine(
        this.state.phase === 'playing',
        speedNorm,
        this.state.turboTimer > 0
      );

      this.render(elapsed, dt, speedNorm);

      const renderMs = performance.now() - frameStart;
      if (renderMs > 12 || rafLag > 24) {
        this.softwarePacedFrames = 8;
      }

      if (this.isSoftwareRenderer) {
        this.paceTimerId = window.setTimeout(() => {
          this.paceTimerId = null;
          this.rafScheduledAt = performance.now();
          this.rafId = window.requestAnimationFrame(loop);
        }, 160);
      } else if (this.softwarePacedFrames > 0) {
        this.softwarePacedFrames -= 1;
        this.paceTimerId = window.setTimeout(() => {
          this.paceTimerId = null;
          this.rafScheduledAt = performance.now();
          this.rafId = window.requestAnimationFrame(loop);
        }, 32);
      } else {
        this.rafScheduledAt = performance.now();
        this.rafId = window.requestAnimationFrame(loop);
      }
    };

    this.rafScheduledAt = performance.now();
    this.rafId = window.requestAnimationFrame(loop);
  }

  public stop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.paceTimerId !== null) {
      window.clearTimeout(this.paceTimerId);
      this.paceTimerId = null;
    }
    this.audio?.setRunnerEngine(false, 0, false);
  }

  private render(t: number, dt: number, speedNorm: number): void {
    const { ctx, width, height, state } = this;
    const visualDepth = clamp(state.depthMeters, 0, 11000);
    const palette = interpolateOceanColors(visualDepth);

    ctx.save();

    // Camera micro-shake on impact or turbo dash
    if (state.shakeTrauma > 0.01) {
      const mag = state.shakeTrauma * state.shakeTrauma * 12;
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    // 1. Dynamic Ocean Backdrop Gradient (shifts Sunlight -> Twilight -> Midnight -> Abyss -> Trench)
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, rgbString(palette.top));
    bgGrad.addColorStop(0.55, rgbString(palette.mid));
    bgGrad.addColorStop(1, rgbString(palette.bottom));
    ctx.fillStyle = bgGrad;
    ctx.fillRect(-16, -16, width + 32, height + 32);

    // 2. Abyssal lava glow near bottom >= 3,800m
    const lavaVis = smoothstep(3700, 4800, visualDepth) * (1 - smoothstep(7800, 9600, visualDepth));
    if (lavaVis > 0.02) {
      const lavaGrad = ctx.createLinearGradient(0, height * 0.68, 0, height);
      lavaGrad.addColorStop(0, 'rgba(234, 88, 12, 0)');
      lavaGrad.addColorStop(1, `rgba(234, 88, 12, ${0.26 * lavaVis})`);
      ctx.fillStyle = lavaGrad;
      ctx.fillRect(0, height * 0.68, width, height * 0.32);
    }

    // 3. Parallax seafloor trench silhouette along bottom
    const scrollPhase = state.phase === 'playing' ? state.elapsed * speedNorm * 3.8 : t * 0.6;
    ctx.fillStyle = 'rgba(2, 6, 18, 0.72)';
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 36) {
      const ridge =
        Math.sin(x * 0.011 + scrollPhase) * 18 +
        Math.cos(x * 0.026 + scrollPhase * 1.4) * 10;
      ctx.lineTo(x, height - 46 + ridge);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    // 4. Streaming hydrodynamic motes / marine snow
    const activeMotion = state.phase === 'playing' ? speedNorm : 0.14;
    ctx.fillStyle =
      visualDepth > 1000 ? 'rgba(103, 232, 249, 0.38)' : 'rgba(224, 247, 255, 0.34)';
    ctx.beginPath();
    for (const m of this.motes) {
      m.x -= activeMotion * m.speedMult * dt;
      if (m.x < -0.04) {
        m.x = 1.04;
        m.y = Math.random();
      }
      const mx = m.x * width;
      const my = m.y * height;
      if (state.turboTimer > 0) {
        ctx.rect(mx, my, 18 + m.r * 5, 1.5);
      } else {
        ctx.moveTo(mx + m.r, my);
        ctx.arc(mx, my, m.r, 0, Math.PI * 2);
      }
    }
    ctx.fill();

    // 5. Three Horizontal Hydrodynamic Current Lanes
    for (let l = 0; l < 3; l++) {
      const ly = LANE_Y_NORMS[l] * height;
      const isCurrent = state.lane === l;
      ctx.strokeStyle = isCurrent
        ? 'rgba(34, 211, 238, 0.24)'
        : 'rgba(148, 163, 184, 0.1)';
      ctx.lineWidth = isCurrent ? 1.5 : 1;
      ctx.setLineDash([12, 16]);
      ctx.lineDashOffset = -scrollPhase * 34;
      ctx.beginPath();
      ctx.moveTo(0, ly);
      ctx.lineTo(width, ly);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 6. Pickups
    for (const pickup of state.pickups) {
      if (!pickup.collected) {
        this.drawPickup(pickup, t);
      }
    }

    // 7. Obstacles + Right-Edge Telegraphs
    for (const obs of state.obstacles) {
      if (!obs.cleared) {
        this.drawObstacle(obs, t);
      }
    }

    // 8. Player Submarine + Headlight Beam + Sonar Shield + Sonar Boost Shockwave
    this.drawPlayerSubmarine(t, state, visualDepth);

    // 9. Pooled Burst Particles
    for (const p of this.burstPool) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      const alpha = clamp(1 - p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  private drawPlayerSubmarine(t: number, state: RunnerState, visualDepth: number): void {
    const { ctx, width, height } = this;
    const isMobile = width < 768;
    const subX = SUB_X_NORM * width;
    const subY =
      state.subYNorm * height + (state.phase === 'title' ? Math.sin(t * 1.9) * 8 : 0);
    const subScale = isMobile ? 0.68 : clamp(width / 1380, 0.82, 1.05);

    // Blink lightly during post-shield invulnerability frames
    if (state.invulnTimer > 0 && Math.floor(state.invulnTimer * 18) % 2 === 1) {
      return;
    }

    // Expanding Sonar Boost Shockwave Ring
    if (state.sonarWaveTimer > 0) {
      const progress = 1 - state.sonarWaveTimer / 0.85;
      const waveR = 32 + progress * Math.max(width, height) * 0.45;
      ctx.save();
      ctx.strokeStyle = `rgba(34, 211, 238, ${(1 - progress) * 0.88})`;
      ctx.lineWidth = 4 - progress * 2.5;
      ctx.beginPath();
      ctx.arc(subX + 20 * subScale, subY, waveR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(subX, subY);
    ctx.scale(subScale, subScale);
    ctx.rotate(state.subTilt);

    // Volumetric forward headlight beam
    const beamLen = 320;
    const beamStrength = lerp(0.32, 0.95, smoothstep(150, 1400, visualDepth));
    const beamGrad = ctx.createLinearGradient(58, 0, 58 + beamLen, 0);
    beamGrad.addColorStop(0, `rgba(207, 250, 254, ${0.28 * beamStrength})`);
    beamGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(58, -8);
    ctx.lineTo(58 + beamLen, -92);
    ctx.lineTo(58 + beamLen, 92);
    ctx.lineTo(58, 8);
    ctx.closePath();
    ctx.fill();

    // Hydro-jet / Turbo thruster plume
    const isTurbo = state.turboTimer > 0 || state.boostTimer > 0;
    const flameLen = isTurbo ? 96 + Math.sin(t * 28) * 18 : 42 + Math.sin(t * 16) * 8;
    const flameGrad = ctx.createLinearGradient(-72, 0, -72 - flameLen, 0);
    flameGrad.addColorStop(0, isTurbo ? 'rgba(251, 191, 36, 0.95)' : 'rgba(103, 232, 249, 0.72)');
    flameGrad.addColorStop(0.5, isTurbo ? 'rgba(34, 211, 238, 0.65)' : 'rgba(34, 211, 238, 0.24)');
    flameGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = flameGrad;
    ctx.beginPath();
    ctx.moveTo(-70, -10);
    ctx.lineTo(-72 - flameLen, 0);
    ctx.lineTo(-70, 10);
    ctx.closePath();
    ctx.fill();

    // Dorsal conning tower
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.65)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-16, -20);
    ctx.lineTo(-7, -36);
    ctx.lineTo(14, -35);
    ctx.lineTo(20, -20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Main bathysphere hull
    const hullGrad = ctx.createLinearGradient(0, -24, 0, 24);
    hullGrad.addColorStop(0, '#334155');
    hullGrad.addColorStop(0.45, '#1e293b');
    hullGrad.addColorStop(1, '#020617');
    ctx.fillStyle = hullGrad;
    ctx.strokeStyle = isTurbo ? '#fbbf24' : 'rgba(103, 232, 249, 0.78)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-66, 0);
    ctx.bezierCurveTo(-52, -22, -6, -25, 32, -21);
    ctx.bezierCurveTo(60, -18, 70, -6, 70, 2);
    ctx.bezierCurveTo(70, 14, 52, 23, 26, 23);
    ctx.bezierCurveTo(-12, 23, -50, 16, -66, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Viewport dome
    ctx.fillStyle = 'rgba(34, 211, 238, 0.78)';
    ctx.strokeStyle = 'rgba(224, 249, 255, 0.85)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(44, -2, 13, -Math.PI * 0.45, Math.PI * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sonar Shield Bubble
    if (state.shields > 0) {
      const pulse = 0.75 + 0.25 * Math.sin(t * 6);
      ctx.strokeStyle =
        state.shields >= 2
          ? `rgba(167, 243, 208, ${0.88 * pulse})`
          : `rgba(56, 189, 248, ${0.82 * pulse})`;
      ctx.fillStyle = `rgba(56, 189, 248, ${0.12 * pulse})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(2, -2, 86, 44, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawPickup(p: RunnerPickup, t: number): void {
    const { ctx, width, height } = this;
    const isMobile = width < 768;
    const px = p.xNorm * width;
    const py = p.yNorm * height + Math.sin(t * 4 + p.phase) * 6;
    const s = isMobile ? 0.82 : 1.0;

    ctx.save();
    ctx.translate(px, py);
    ctx.scale(s, s);

    if (p.kind === 'pearl') {
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
      glow.addColorStop(0, 'rgba(236, 254, 255, 0.96)');
      glow.addColorStop(0.42, 'rgba(34, 211, 238, 0.82)');
      glow.addColorStop(1, 'rgba(34, 211, 238, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'shield') {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + t * 1.4;
        const rx = Math.cos(a) * 16;
        const ry = Math.sin(a) * 16;
        if (i === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Turbo Hydro-Jet orb
      ctx.fillStyle = 'rgba(251, 191, 36, 0.26)';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(7, -1);
      ctx.lineTo(-2, -9);
      ctx.lineTo(0, -2);
      ctx.lineTo(-8, 1);
      ctx.lineTo(2, 9);
      ctx.lineTo(0, 2);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  private drawObstacle(obs: RunnerObstacle, t: number): void {
    const { ctx, width, height } = this;
    const isMobile = width < 768;
    const ox = obs.xNorm * width;
    const oy = obs.yNorm * height;
    const s = isMobile ? 0.78 : 1.0;

    // Right-edge warning indicator during whale or geyser telegraph
    if (obs.telegraphTimer > 0) {
      const pulse = 0.55 + 0.45 * Math.sin(t * 22);
      ctx.save();
      ctx.fillStyle = `rgba(251, 113, 133, ${0.88 * pulse})`;
      ctx.strokeStyle = 'rgba(255, 228, 230, 0.9)';
      ctx.lineWidth = 1.5;
      const wx = width - 24;
      ctx.beginPath();
      ctx.moveTo(wx - 14, oy);
      ctx.lineTo(wx + 6, oy - 11);
      ctx.lineTo(wx + 6, oy + 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(s, s);

    if (obs.kind === 'mine') {
      ctx.rotate(t * 0.4 + obs.phase);
      // Spikes
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 16, Math.sin(a) * 16);
        ctx.lineTo(Math.cos(a) * 28, Math.sin(a) * 28);
        ctx.stroke();
      }
      // Body
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Blinking fuse lamp
      const blink = 0.45 + 0.55 * Math.sin(t * 8 + obs.phase);
      ctx.fillStyle = `rgba(251, 113, 133, ${blink})`;
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (obs.kind === 'whale') {
      // Rushing sperm whale heading left
      const tailWave = Math.sin(t * 7 + obs.phase) * 8;
      ctx.fillStyle = '#09152b';
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-64, -10);
      ctx.lineTo(-66, 9);
      ctx.quadraticCurveTo(-40, 18, -10, 16);
      ctx.quadraticCurveTo(28, 14, 58, 4 + tailWave * 0.5);
      ctx.lineTo(78, -14 + tailWave);
      ctx.lineTo(68, 2 + tailWave * 0.7);
      ctx.lineTo(78, 16 + tailWave);
      ctx.lineTo(58, -3 + tailWave * 0.5);
      ctx.quadraticCurveTo(22, -18, -24, -18);
      ctx.quadraticCurveTo(-48, -18, -64, -10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fda4af';
      ctx.beginPath();
      ctx.arc(-40, 2, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (obs.kind === 'rock') {
      // Jagged basalt trench outcrop
      ctx.fillStyle = '#0b1222';
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-30, 32);
      ctx.lineTo(-22, -14);
      ctx.lineTo(-4, -36);
      ctx.lineTo(14, -18);
      ctx.lineTo(28, -28);
      ctx.lineTo(32, 32);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Hydrothermal geyser jet
      const plumeH = 44 + Math.sin(t * 14 + obs.phase) * 8;
      const gGrad = ctx.createLinearGradient(0, 36, 0, -plumeH);
      gGrad.addColorStop(0, 'rgba(234, 88, 12, 0.95)');
      gGrad.addColorStop(0.55, 'rgba(251, 146, 60, 0.75)');
      gGrad.addColorStop(1, 'rgba(254, 240, 138, 0.12)');
      ctx.fillStyle = gGrad;
      ctx.beginPath();
      ctx.moveTo(-22, 36);
      ctx.lineTo(-10, -plumeH);
      ctx.lineTo(10, -plumeH);
      ctx.lineTo(22, 36);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(-24, 40);
      ctx.lineTo(-14, 16);
      ctx.lineTo(14, 16);
      ctx.lineTo(24, 40);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }
}
