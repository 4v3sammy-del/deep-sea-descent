import type { ScanTargetScreenPos } from '../components/ScanOverlay';
import {
  getPressureStressState,
  SPECIMENS,
  type SpecimenId,
} from '../ocean/specimens';
import {
  clamp,
  interpolateOceanColors,
  lerp,
  rgbString,
  smoothstep,
} from '../ocean/telemetry';

interface Bubble {
  x: number;
  y: number;
  r: number;
  speed: number;
  phase: number;
  alpha: number;
}

interface PropBubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
}

interface MarineSnowFlake {
  x: number;
  y: number;
  r: number;
  speedY: number;
  driftX: number;
  phase: number;
  layer: number;
}

interface Jellyfish {
  x: number;
  y: number;
  scale: number;
  hue: string;
  secondaryHue: string;
  speedY: number;
  phase: number;
  isHero?: boolean;
}

interface Anglerfish {
  x: number;
  y: number;
  dir: 1 | -1;
  scale: number;
  speedX: number;
  phase: number;
  isHero?: boolean;
}

interface SilhouetteSwimmer {
  x: number;
  y: number;
  dir: 1 | -1;
  scale: number;
  speed: number;
  phase: number;
  kind: 'manta' | 'whale';
  layer: number;
  isHero?: boolean;
}

interface VentPlumeParticle {
  ventIndex: number;
  xOffset: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
}

interface SonarWave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

export interface OceanRendererCallbacks {
  onFrameDepthUpdate?: (lerpedDepth: number) => void;
  onScanTargetsUpdate?: (targets: ScanTargetScreenPos[]) => void;
}

export class OceanRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: OceanRendererCallbacks;

  private width = 1440;
  private height = 900;
  private dpr = 1;

  // Offscreen depth-based displacement & caustic refraction buffer
  private dispCanvas: HTMLCanvasElement;
  private dispCtx: CanvasRenderingContext2D;
  private dispWidth = 64;
  private dispHeight = 36;
  private dispImageData: ImageData;
  private frameCounter = 0;

  private targetDepth = 0;
  private currentDepth = 0;

  private targetMouseX = 0.56;
  private targetMouseY = 0.46;
  private currentMouseX = 0.56;
  private currentMouseY = 0.46;
  private hasPointerMoved = false;

  private lockedSpecimenId: SpecimenId | null = null;

  private rafId: number | null = null;
  private paceTimerId: number | null = null;
  private rafScheduledAt = 0;
  private softwarePacedFrames = 0;
  private startTime = performance.now();
  private lastTime = performance.now();
  private lastNotifiedDepth = -1;

  // Procedural entities
  private bubbles: Bubble[] = [];
  private propBubbles: PropBubble[] = [];
  private snowFlakes: MarineSnowFlake[] = [];
  private jellyfish: Jellyfish[] = [];
  private anglerfish: Anglerfish[] = [];
  private swimmers: SilhouetteSwimmer[] = [];
  private ventParticles: VentPlumeParticle[] = [];
  private sonarWaves: SonarWave[] = [];

  private lastSubBowX = 320;
  private lastSubBowY = 440;

  private readonly ventPositions = [0.22, 0.44, 0.78];

  // Reusable scan target coordinate buffer
  private readonly targetPositions = new Map<SpecimenId, ScanTargetScreenPos>();

  constructor(canvas: HTMLCanvasElement, callbacks: OceanRendererCallbacks = {}) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Could not acquire 2D canvas context');
    }
    this.ctx = context;
    this.callbacks = callbacks;

    this.dispCanvas = document.createElement('canvas');
    this.dispCanvas.width = this.dispWidth;
    this.dispCanvas.height = this.dispHeight;
    const dCtx = this.dispCanvas.getContext('2d');
    if (!dCtx) {
      throw new Error('Could not acquire offscreen displacement context');
    }
    this.dispCtx = dCtx;
    this.dispImageData = this.dispCtx.createImageData(this.dispWidth, this.dispHeight);

    for (const s of SPECIMENS) {
      this.targetPositions.set(s.id, { id: s.id, x: 0, y: 0, visible: false });
    }

    this.seedEntities();
    this.resize();
  }

  private seedEntities(): void {
    // Rising silver bubbles for Act I
    for (let i = 0; i < 55; i++) {
      this.bubbles.push({
        x: Math.random(),
        y: Math.random(),
        r: 1.5 + Math.random() * 4.2,
        speed: 0.04 + Math.random() * 0.085,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.22 + Math.random() * 0.42,
      });
    }

    // Propeller wash bubbles seeded near submarine stern
    for (let i = 0; i < 18; i++) {
      const maxLife = 0.8 + Math.random() * 0.9;
      this.propBubbles.push({
        x: -20 - Math.random() * 140,
        y: (Math.random() - 0.5) * 24,
        vx: -(45 + Math.random() * 55),
        vy: -(12 + Math.random() * 24),
        r: 1.6 + Math.random() * 3.4,
        life: Math.random() * maxLife,
        maxLife,
      });
    }

    // Marine snow flakes for Acts III-V
    for (let i = 0; i < 135; i++) {
      const layer = Math.random();
      this.snowFlakes.push({
        x: Math.random(),
        y: Math.random(),
        r: 0.7 + layer * 1.8,
        speedY: 0.008 + layer * 0.018,
        driftX: (Math.random() - 0.5) * 0.008,
        phase: Math.random() * Math.PI * 2,
        layer,
      });
    }

    // Twilight zone manta rays & giant sperm whales (Act II)
    this.swimmers = [
      { x: 0.45, y: 0.34, dir: 1, scale: 1.38, speed: 0.018, phase: 0.3, kind: 'manta', layer: 0.95, isHero: true },
      { x: 0.78, y: 0.58, dir: -1, scale: 0.86, speed: 0.014, phase: 2.1, kind: 'manta', layer: 0.55 },
      { x: 0.26, y: 0.21, dir: 1, scale: 0.62, speed: 0.01, phase: 4.0, kind: 'manta', layer: 0.35 },
      { x: 0.5, y: 0.66, dir: -1, scale: 1.48, speed: 0.009, phase: 1.2, kind: 'whale', layer: 0.9, isHero: true },
      { x: 0.14, y: 0.78, dir: 1, scale: 0.95, speed: 0.0065, phase: 3.4, kind: 'whale', layer: 0.42 },
    ];

    // Bioluminescent Atolla crown jellyfish (Act III)
    const jellyPalettes = [
      { hue: '#22d3ee', secondaryHue: '#67e8f9' },
      { hue: '#a855f7', secondaryHue: '#e879f9' },
      { hue: '#ec4899', secondaryHue: '#f472b6' },
      { hue: '#38bdf8', secondaryHue: '#818cf8' },
    ];
    for (let i = 0; i < 7; i++) {
      const palette = jellyPalettes[i % jellyPalettes.length];
      const isHero = i === 0;
      this.jellyfish.push({
        x: isHero ? 0.5 : 0.14 + (i / 6.5) * 0.76,
        y: isHero ? 0.55 : 0.2 + ((i * 0.23) % 0.62),
        scale: isHero ? 1.45 : 0.72 + (i % 3) * 0.22,
        hue: palette.hue,
        secondaryHue: palette.secondaryHue,
        speedY: isHero ? 0.006 : 0.011 + (i % 3) * 0.004,
        phase: i * 1.1,
        isHero,
      });
    }

    // Anglerfish lurking in Midnight Zone (Act III)
    this.anglerfish = [
      { x: 0.42, y: 0.69, dir: -1, scale: 1.35, speedX: 0.008, phase: 0.8, isHero: true },
      { x: 0.8, y: 0.32, dir: -1, scale: 0.92, speedX: 0.007, phase: 2.7 },
      { x: 0.22, y: 0.78, dir: 1, scale: 0.82, speedX: 0.009, phase: 4.1 },
    ];

    // Hydrothermal vent particles (Act IV) - keep <= 36 for SwiftShader headroom
    for (let i = 0; i < 36; i++) {
      const ventIndex = i % this.ventPositions.length;
      const maxLife = 1.6 + Math.random() * 2.2;
      this.ventParticles.push({
        ventIndex,
        xOffset: (Math.random() - 0.5) * 18,
        vy: -(48 + Math.random() * 68),
        life: Math.random() * maxLife,
        maxLife,
        size: 3.5 + Math.random() * 6.5,
      });
    }
  }

  public resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  public setTargetDepth(depthMeters: number): void {
    this.targetDepth = clamp(depthMeters, 0, 11000);
  }

  public snapToDepth(depthMeters: number): void {
    this.targetDepth = clamp(depthMeters, 0, 11000);
    this.currentDepth = this.targetDepth;
  }

  public setPointerPosition(clientX: number, clientY: number): void {
    this.targetMouseX = clamp(clientX / Math.max(1, this.width), 0, 1);
    this.targetMouseY = clamp(clientY / Math.max(1, this.height), 0, 1);
    this.hasPointerMoved = true;
  }

  public setLockedSpecimen(id: SpecimenId | null): void {
    this.lockedSpecimenId = id;
  }

  public triggerSonarWave(): void {
    if (this.sonarWaves.length >= 4) {
      this.sonarWaves.shift();
    }
    this.sonarWaves.push({
      x: this.lastSubBowX,
      y: this.lastSubBowY,
      radius: 18,
      maxRadius: Math.max(this.width, this.height) * 0.78,
      alpha: 0.92,
    });
  }

  private readonly isSoftwareRenderer = OceanRenderer.detectSoftwareRenderer();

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

      // Smooth 60 FPS linear interpolation (lerp)
      const depthLerpRate = 1 - Math.exp(-9.5 * dt);
      this.currentDepth = lerp(this.currentDepth, this.targetDepth, depthLerpRate);

      const pointerRate = 1 - Math.exp(-10 * dt);
      this.currentMouseX = lerp(this.currentMouseX, this.targetMouseX, pointerRate);
      this.currentMouseY = lerp(this.currentMouseY, this.targetMouseY, pointerRate);

      if (Math.abs(this.currentDepth - this.lastNotifiedDepth) > 0.35) {
        this.lastNotifiedDepth = this.currentDepth;
        this.callbacks.onFrameDepthUpdate?.(this.currentDepth);
      }

      this.render(elapsed, dt);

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
  }

  private setTargetPosition(id: SpecimenId, rawX: number, rawY: number, visible: boolean): void {
    const slot = this.targetPositions.get(id);
    if (!slot) return;
    if (!visible) {
      slot.visible = false;
      return;
    }
    const isMobile = this.width < 768;
    const minX = isMobile ? 72 : 165;
    const maxX = isMobile ? this.width - 72 : Math.max(minX + 60, this.width - 915);
    const minY = isMobile ? 108 : 84;
    const maxY = isMobile ? Math.round(this.height * 0.43) : this.height - 60;

    slot.x = clamp(rawX, minX, Math.max(minX + 10, maxX));
    slot.y = clamp(rawY, minY, Math.max(minY + 10, maxY));
    slot.visible = true;
  }

  private render(t: number, dt: number): void {
    const { ctx, width, height, currentDepth } = this;
    const palette = interpolateOceanColors(currentDepth);

    // Clear visibility flags for this frame
    for (const s of SPECIMENS) {
      const slot = this.targetPositions.get(s.id);
      if (slot) slot.visible = false;
    }

    // 1. Base ocean vertical depth gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, rgbString(palette.top));
    bgGrad.addColorStop(0.55, rgbString(palette.mid));
    bgGrad.addColorStop(1, rgbString(palette.bottom));
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // 2. Depth-based displacement map & fluid caustic refraction overlay
    this.renderDepthDisplacementField(t, currentDepth);

    const mx = (this.hasPointerMoved ? this.currentMouseX : 0.44 + Math.sin(t * 0.42) * 0.06) * width;
    const my = (this.hasPointerMoved ? this.currentMouseY : 0.45 + Math.cos(t * 0.34) * 0.07) * height;
    const headlightStrength = lerp(0.26, 1.0, smoothstep(140, 1200, currentDepth));
    const spotlightCursorBoost = smoothstep(820, 1250, currentDepth);

    // Compute submersible anchor & orientation first so beams layer cleanly behind/around creatures
    const isMobile = width < 768;
    const stress = getPressureStressState(currentDepth);
    const vibAmp = stress.stressRatio * 2.5;
    const vibX = vibAmp > 0.05 ? Math.sin(t * 47) * vibAmp : 0;
    const vibY = vibAmp > 0.05 ? Math.cos(t * 59) * vibAmp * 0.8 : 0;

    const subScale = isMobile ? 0.68 : clamp(width / 1380, 0.85, 1.12);
    const subX = (isMobile ? width * 0.21 : width * 0.2) + vibX;
    const subY = (isMobile ? height * 0.24 : height * 0.49) + Math.sin(t * 1.15) * 7 + vibY;
    const subTilt = clamp(((my - subY) / Math.max(240, height)) * 0.38, -0.22, 0.22);
    this.lastSubBowX = subX + Math.cos(subTilt) * 72 * subScale;
    this.lastSubBowY = subY + Math.sin(subTilt) * 72 * subScale;

    // 3. Act I: Surface Oasis + Dolphins & Sea Turtles (0m - 260m)
    const act1Alpha = 1 - smoothstep(150, 400, currentDepth);
    if (act1Alpha > 0.01) {
      this.renderSunbeamsAndSurface(t, dt, act1Alpha, currentDepth);
      if (currentDepth <= 260) {
        this.renderSunlightMarineLife(t, act1Alpha, currentDepth);
      }
    }

    // 4. Act II: Twilight Zone Giant Manta Rays & Sperm Whales (160m - 1,220m)
    const act2Alpha =
      smoothstep(130, 300, currentDepth) * (1 - smoothstep(920, 1280, currentDepth));
    if (act2Alpha > 0.01) {
      this.renderTwilightSwimmers(t, dt, act2Alpha, currentDepth);
    }

    // 5. Act III: Midnight Zone + Giant Squid, Jellyfish, Anglerfish & 3,800m Titanic
    const act3Alpha =
      smoothstep(780, 1120, currentDepth) * (1 - smoothstep(3850, 4300, currentDepth));

    const titanicAlpha =
      smoothstep(3250, 3600, currentDepth) * (1 - smoothstep(3980, 4320, currentDepth));
    if (titanicAlpha > 0.01) {
      this.renderTitanicWreck(t, titanicAlpha, mx, my, spotlightCursorBoost);
    }

    if (act3Alpha > 0.01) {
      this.renderGiantSquid(t, act3Alpha, mx, my, spotlightCursorBoost, currentDepth);
      this.renderBioluminescentLife(t, dt, act3Alpha, mx, my, spotlightCursorBoost, currentDepth);
    }

    // 6. Act IV: Abyssal Plain seafloor ridges, hydrothermal vents & Dumbo Octopus (3,850m - 7,100m)
    const act4Alpha =
      smoothstep(3800, 4200, currentDepth) * (1 - smoothstep(6250, 7400, currentDepth));
    if (act4Alpha > 0.01) {
      this.renderHydrothermalFloor(t, dt, act4Alpha, currentDepth);
    }
    if (currentDepth >= 4000 && currentDepth <= 7000) {
      const dumboAlpha =
        smoothstep(4000, 4350, currentDepth) * (1 - smoothstep(6450, 6950, currentDepth));
      if (dumboAlpha > 0.01) {
        this.renderDumboOctopus(t, dumboAlpha, mx, my, spotlightCursorBoost, currentDepth);
      }
    }

    // 7. Act V: Challenger Deep Trench Walls, Snailfish & 1960 Trieste Marker (6,000m - 11,000m)
    const act5Alpha = smoothstep(5800, 8100, currentDepth);
    if (act5Alpha > 0.01) {
      this.renderChallengerTrench(t, act5Alpha, currentDepth, mx, my, spotlightCursorBoost);
    }
    if (currentDepth >= 6400 && currentDepth <= 10100) {
      const snailAlpha =
        smoothstep(6450, 6850, currentDepth) * (1 - smoothstep(9550, 10050, currentDepth));
      if (snailAlpha > 0.01) {
        this.renderHadalSnailfish(t, snailAlpha, mx, my, spotlightCursorBoost, currentDepth);
      }
    }
    if (currentDepth >= 8650) {
      const triesteAlpha = smoothstep(8650, 9200, currentDepth);
      if (triesteAlpha > 0.01) {
        this.renderTriesteMarker(t, triesteAlpha, mx, my, spotlightCursorBoost, currentDepth);
      }
    }

    // 8. Marine Snow across Midnight -> Trench (850m - 11,000m)
    const snowAlpha = smoothstep(820, 1300, currentDepth);
    if (snowAlpha > 0.01) {
      this.renderMarineSnow(t, dt, snowAlpha, mx, my, spotlightCursorBoost);
    }

    // 9. Twin Sweeping Volumetric Headlights + Submersible Hull + Prop Wash + Sonar Waves
    this.renderHeadlightBeams(subX, subY, subScale, subTilt, mx, my, headlightStrength, currentDepth);
    this.renderSubmersible(t, dt, subX, subY, subScale, subTilt, stress.stressRatio);
    this.renderSonarWaves(dt);

    // Soft cursor beam pool below 1,000m
    if (spotlightCursorBoost > 0.01) {
      this.renderCursorSpotlightHalo(mx, my, spotlightCursorBoost, currentDepth);
    }

    // 10. Locked Specimen Sci-Fi Scanner Ring + Bow Telemetry Line
    if (this.lockedSpecimenId) {
      const locked = this.targetPositions.get(this.lockedSpecimenId);
      if (locked && locked.visible) {
        this.renderScannerLock(t, subX + 68 * subScale, subY - 6 * subScale, locked.x, locked.y);
      }
    }

    // Push live reticle coordinates to DOM overlay
    if (this.callbacks.onScanTargetsUpdate) {
      this.callbacks.onScanTargetsUpdate(Array.from(this.targetPositions.values()));
    }
  }

  private renderDepthDisplacementField(t: number, depth: number): void {
    const { dispWidth, dispHeight, dispImageData, dispCtx, ctx, width, height } = this;
    this.frameCounter += 1;

    if (this.frameCounter % 2 === 1) {
      const data = dispImageData.data;

      const shallowFactor = 1 - smoothstep(0, 600, depth);
      const abyssThermalFactor =
        smoothstep(3800, 4500, depth) * (1 - smoothstep(6200, 7600, depth));
      const bioFactor = smoothstep(900, 1800, depth) * (1 - smoothstep(3800, 4500, depth));

      const freqX = lerp(0.085, 0.042, clamp(depth / 4000, 0, 1));
      const freqY = lerp(0.11, 0.055, clamp(depth / 4000, 0, 1));
      const speed = lerp(1.6, 0.45, clamp(depth / 6000, 0, 1));
      const depthOffset = depth * 0.004;

      for (let y = 0; y < dispHeight; y++) {
        for (let x = 0; x < dispWidth; x++) {
          const idx = (y * dispWidth + x) * 4;
          const w1 = Math.sin(x * freqX + t * speed + Math.cos(y * freqY - t * 0.7 + depthOffset));
          const w2 = Math.cos((x - y) * freqX * 1.4 - t * speed * 0.8 + depthOffset * 0.5);
          const ridge = Math.pow(Math.max(0, (w1 + w2) * 0.5), 2.2);

          const r =
            18 * shallowFactor +
            210 * abyssThermalFactor * clamp(y / dispHeight, 0, 1) +
            28 * bioFactor;
          const g =
            165 * shallowFactor +
            88 * abyssThermalFactor * clamp(y / dispHeight, 0, 1) +
            125 * bioFactor;
          const b =
            210 * shallowFactor +
            25 * abyssThermalFactor +
            185 * bioFactor +
            45 * (1 - shallowFactor);

          const intensity =
            ridge * (0.24 * shallowFactor + 0.11 * bioFactor + 0.14 * abyssThermalFactor + 0.04);

          data[idx] = Math.min(255, r);
          data[idx + 1] = Math.min(255, g);
          data[idx + 2] = Math.min(255, b);
          data[idx + 3] = Math.min(255, Math.floor(intensity * 255));
        }
      }

      dispCtx.putImageData(dispImageData, 0, 0);
    }

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'low';
    ctx.drawImage(this.dispCanvas, 0, 0, width, height);
    ctx.restore();
  }

  private renderSunbeamsAndSurface(t: number, dt: number, alpha: number, depth: number): void {
    const { ctx, width, height } = this;
    ctx.save();

    const beamCount = 5;
    const beamGrad = ctx.createLinearGradient(0, 0, 0, height * 0.88);
    beamGrad.addColorStop(0, `rgba(186, 246, 255, ${0.12 * alpha})`);
    beamGrad.addColorStop(0.5, `rgba(56, 189, 248, ${0.06 * alpha})`);
    beamGrad.addColorStop(1, 'rgba(8, 131, 149, 0)');
    ctx.fillStyle = beamGrad;

    for (let i = 0; i < beamCount; i++) {
      const baseX = (i / (beamCount - 1)) * width * 0.9 + Math.sin(t * 0.45 + i) * 32;
      const topW = 54 + (i % 3) * 28;
      const bottomW = topW * 3.2;
      const slant = 150 + i * 32 + Math.sin(t * 0.35 + i * 1.3) * 22;

      ctx.beginPath();
      ctx.moveTo(baseX - topW * 0.5, -10);
      ctx.lineTo(baseX + topW * 0.5, -10);
      ctx.lineTo(baseX + slant + bottomW * 0.5, height * 0.9);
      ctx.lineTo(baseX + slant - bottomW * 0.5, height * 0.9);
      ctx.closePath();
      ctx.fill();
    }

    const surfaceVis = 1 - smoothstep(0, 120, depth);
    if (surfaceVis > 0.01) {
      const waveBaseY = lerp(54, -90, 1 - surfaceVis);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let x = 0; x <= width; x += 24) {
        const y =
          waveBaseY +
          Math.sin(x * 0.008 + t * 1.4) * 9 +
          Math.cos(x * 0.017 - t * 1.1) * 5;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width, 0);
      ctx.closePath();

      const surfGrad = ctx.createLinearGradient(0, 0, 0, waveBaseY + 30);
      surfGrad.addColorStop(0, `rgba(224, 249, 255, ${0.42 * surfaceVis})`);
      surfGrad.addColorStop(1, `rgba(103, 232, 249, ${0.06 * surfaceVis})`);
      ctx.fillStyle = surfGrad;
      ctx.fill();
    }

    for (const b of this.bubbles) {
      b.y -= b.speed * dt;
      if (b.y < -0.05) {
        b.y = 1.05;
        b.x = Math.random();
      }
      const bx = (b.x + Math.sin(t * 1.6 + b.phase) * 0.008) * width;
      const by = b.y * height;
      const ba = b.alpha * alpha;

      ctx.strokeStyle = `rgba(224, 247, 255, ${ba})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(bx, by, b.r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = `rgba(255, 255, 255, ${ba * 0.75})`;
      ctx.beginPath();
      ctx.arc(bx - b.r * 0.32, by - b.r * 0.32, Math.max(0.7, b.r * 0.25), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private renderSunlightMarineLife(t: number, alpha: number, depth: number): void {
    const { ctx, width, height } = this;
    const isMobile = width < 768;

    // 1. Bottlenose Dolphin pod (hero + 2 wingmates)
    const heroDolphinX = (isMobile ? 0.64 : 0.39) * width + Math.sin(t * 0.52) * width * 0.04;
    const heroDolphinY = (isMobile ? 0.28 : 0.31) * height + Math.sin(t * 1.35) * 12;
    const dolphinScale = isMobile ? 0.68 : 1.12;

    this.drawDolphin(heroDolphinX, heroDolphinY, dolphinScale, 1, t, 0, alpha);
    this.drawDolphin(
      heroDolphinX - 102 * dolphinScale,
      heroDolphinY - 44 * dolphinScale,
      dolphinScale * 0.66,
      1,
      t,
      0.8,
      alpha * 0.78
    );
    this.drawDolphin(
      heroDolphinX + 58 * dolphinScale,
      heroDolphinY + 48 * dolphinScale,
      dolphinScale * 0.54,
      1,
      t,
      1.6,
      alpha * 0.62
    );

    if (depth <= 260) {
      this.setTargetPosition('dolphin', heroDolphinX + 8 * dolphinScale, heroDolphinY - 34, true);
    }

    // 2. Green Sea Turtles (hero + distant turtle)
    const heroTurtleX = (isMobile ? 0.5 : 0.37) * width + Math.cos(t * 0.38) * width * 0.032;
    const heroTurtleY = (isMobile ? 0.41 : 0.65) * height + Math.sin(t * 0.9 + 1.1) * 10;
    const turtleScale = isMobile ? 0.7 : 1.08;

    this.drawSeaTurtle(heroTurtleX, heroTurtleY, turtleScale, 1, t, 0.4, alpha);
    this.drawSeaTurtle(
      width * (isMobile ? 0.8 : 0.5) + Math.sin(t * 0.28) * 26,
      height * (isMobile ? 0.19 : 0.19),
      turtleScale * 0.56,
      -1,
      t,
      2.3,
      alpha * 0.65
    );

    if (depth <= 240) {
      this.setTargetPosition('turtle', heroTurtleX, heroTurtleY - 34, true);
    }

    void ctx;
  }

  private drawDolphin(
    x: number,
    y: number,
    scale: number,
    dir: 1 | -1,
    t: number,
    phase: number,
    alpha: number
  ): void {
    const { ctx } = this;
    const tailSwing = Math.sin(t * 4.2 + phase) * 11;
    const pitch = Math.cos(t * 1.35 + phase) * 0.09;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir * scale, scale);
    ctx.rotate(pitch);

    // Body silhouette
    const bodyGrad = ctx.createLinearGradient(0, -24, 0, 22);
    bodyGrad.addColorStop(0, `rgba(18, 65, 96, ${alpha * 0.94})`);
    bodyGrad.addColorStop(0.58, `rgba(56, 132, 168, ${alpha * 0.92})`);
    bodyGrad.addColorStop(1, `rgba(186, 236, 250, ${alpha * 0.88})`);
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = `rgba(186, 246, 255, ${alpha * 0.45})`;
    ctx.lineWidth = 1.2;

    ctx.beginPath();
    ctx.moveTo(86, 4); // Rostrum tip
    ctx.quadraticCurveTo(72, -1, 62, -7);
    ctx.quadraticCurveTo(38, -22, 4, -22);
    // Dorsal fin
    ctx.quadraticCurveTo(-8, -46, -20, -44);
    ctx.quadraticCurveTo(-14, -24, -18, -19);
    ctx.quadraticCurveTo(-52, -14, -84, -4 + tailSwing * 0.6);
    // Tail fluke
    ctx.lineTo(-104, -18 + tailSwing);
    ctx.lineTo(-93, tailSwing * 0.8);
    ctx.lineTo(-104, 16 + tailSwing);
    ctx.lineTo(-84, 5 + tailSwing * 0.6);
    ctx.quadraticCurveTo(-45, 16, 4, 18);
    ctx.quadraticCurveTo(45, 16, 66, 9);
    ctx.quadraticCurveTo(78, 8, 86, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Pectoral flipper
    ctx.fillStyle = `rgba(22, 78, 110, ${alpha * 0.9})`;
    ctx.beginPath();
    ctx.moveTo(18, 10);
    ctx.quadraticCurveTo(6, 30, -8, 28);
    ctx.quadraticCurveTo(2, 16, 6, 10);
    ctx.closePath();
    ctx.fill();

    // Eye glint
    ctx.fillStyle = `rgba(224, 249, 255, ${alpha * 0.9})`;
    ctx.beginPath();
    ctx.arc(54, -2, 2.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawSeaTurtle(
    x: number,
    y: number,
    scale: number,
    dir: 1 | -1,
    t: number,
    phase: number,
    alpha: number
  ): void {
    const { ctx } = this;
    const flap = Math.sin(t * 2.5 + phase) * 16;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir * scale, scale);
    ctx.rotate(Math.sin(t * 0.9 + phase) * 0.08);

    // Rear paddle
    ctx.fillStyle = `rgba(38, 102, 92, ${alpha * 0.88})`;
    ctx.beginPath();
    ctx.ellipse(-42, 10, 14, 7, 0.35, 0, Math.PI * 2);
    ctx.fill();

    // Head
    ctx.fillStyle = `rgba(48, 128, 108, ${alpha * 0.92})`;
    ctx.beginPath();
    ctx.ellipse(42, 2, 14, 9, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(224, 250, 245, ${alpha * 0.85})`;
    ctx.beginPath();
    ctx.arc(47, -1, 1.9, 0, Math.PI * 2);
    ctx.fill();

    // Carapace shell
    const shellGrad = ctx.createLinearGradient(-34, -22, 30, 16);
    shellGrad.addColorStop(0, `rgba(20, 74, 68, ${alpha * 0.95})`);
    shellGrad.addColorStop(0.55, `rgba(45, 130, 105, ${alpha * 0.92})`);
    shellGrad.addColorStop(1, `rgba(110, 196, 165, ${alpha * 0.85})`);
    ctx.fillStyle = shellGrad;
    ctx.strokeStyle = `rgba(167, 243, 208, ${alpha * 0.48})`;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-38, 6);
    ctx.bezierCurveTo(-30, -24, 22, -24, 34, 4);
    ctx.quadraticCurveTo(0, 14, -38, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Scute markings
    ctx.strokeStyle = `rgba(15, 58, 52, ${alpha * 0.55})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-16, -12);
    ctx.lineTo(-8, 6);
    ctx.moveTo(4, -13);
    ctx.lineTo(8, 7);
    ctx.stroke();

    // Sweeping front flipper
    ctx.fillStyle = `rgba(52, 148, 122, ${alpha * 0.92})`;
    ctx.strokeStyle = `rgba(167, 243, 208, ${alpha * 0.4})`;
    ctx.beginPath();
    ctx.moveTo(14, 6);
    ctx.quadraticCurveTo(4, 28 + flap * 0.7, -18, 26 + flap);
    ctx.quadraticCurveTo(-4, 14 + flap * 0.4, 2, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private renderTwilightSwimmers(t: number, dt: number, alpha: number, depth: number): void {
    const { ctx, width, height } = this;
    ctx.save();

    for (let i = 0; i < 4; i++) {
      const sx = width * (0.2 + i * 0.22) + Math.sin(t * 0.25 + i) * 30;
      const grad = ctx.createLinearGradient(sx, 0, sx + 90, height * 0.75);
      grad.addColorStop(0, `rgba(59, 130, 246, ${0.07 * alpha})`);
      grad.addColorStop(1, 'rgba(5, 25, 55, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(sx - 40, 0);
      ctx.lineTo(sx + 40, 0);
      ctx.lineTo(sx + 210, height * 0.8);
      ctx.lineTo(sx - 70, height * 0.8);
      ctx.closePath();
      ctx.fill();
    }

    const isMobile = width < 768;

    for (const s of this.swimmers) {
      let px: number;
      let py: number;

      if (s.isHero) {
        // Patrol cleanly in the illuminated corridor ahead of the submersible
        const centerRatio =
          s.kind === 'manta' ? (isMobile ? 0.64 : 0.4) : isMobile ? 0.52 : 0.41;
        const patrolOffset = Math.sin(t * 0.4 + s.phase) * 0.045;
        px = (centerRatio + patrolOffset) * width;
        py =
          (isMobile ? (s.kind === 'manta' ? 0.35 : 0.48) : s.y) * height +
          Math.sin(t * 0.8 + s.phase) * 12;
      } else {
        s.x += s.dir * s.speed * dt;
        if (s.dir === 1 && s.x > 1.2) s.x = -0.2;
        if (s.dir === -1 && s.x < -0.2) s.x = 1.2;
        px = s.x * width;
        py = s.y * height + Math.sin(t * 0.7 + s.phase) * 14 * s.layer;
      }

      const silhouetteAlpha = alpha * (0.45 + s.layer * 0.45);
      const effectiveScale = s.scale * (isMobile ? 0.68 : 0.96);

      ctx.save();
      ctx.translate(px, py);
      ctx.scale(s.dir * effectiveScale, effectiveScale);

      if (s.kind === 'manta') {
        const wingFlap = Math.sin(t * 2.2 + s.phase) * 16;
        ctx.fillStyle = `rgba(6, 24, 54, ${silhouetteAlpha})`;
        ctx.strokeStyle = `rgba(56, 189, 248, ${silhouetteAlpha * 0.55})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(46, 0);
        // Cephalic lobe fins
        ctx.lineTo(54, -9);
        ctx.lineTo(42, -6);
        ctx.quadraticCurveTo(24, -18, -8, -48 + wingFlap);
        ctx.quadraticCurveTo(-26, -15, -38, -6);
        ctx.lineTo(-102, 0);
        ctx.lineTo(-38, 6);
        ctx.quadraticCurveTo(-26, 15, -8, 48 - wingFlap * 0.6);
        ctx.quadraticCurveTo(24, 18, 42, 6);
        ctx.lineTo(54, 9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Pale gill markings on underside rim
        ctx.strokeStyle = `rgba(125, 211, 252, ${silhouetteAlpha * 0.35})`;
        ctx.beginPath();
        for (let g = 0; g < 4; g++) {
          ctx.moveTo(14 - g * 6, -7);
          ctx.lineTo(12 - g * 6, 7);
        }
        ctx.stroke();

        if (s.isHero && depth >= 160 && depth <= 960) {
          this.setTargetPosition('manta', px, py - 46 * effectiveScale, true);
        }
      } else {
        const tailWave = Math.sin(t * 1.4 + s.phase) * 9;
        ctx.fillStyle = `rgba(4, 17, 42, ${silhouetteAlpha})`;
        ctx.strokeStyle = `rgba(96, 165, 250, ${silhouetteAlpha * 0.45})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(116, -16);
        ctx.lineTo(118, 10);
        ctx.quadraticCurveTo(88, 24, 44, 22);
        ctx.quadraticCurveTo(-22, 20, -90, 6 + tailWave * 0.5);
        ctx.lineTo(-124, -18 + tailWave);
        ctx.lineTo(-108, 2 + tailWave * 0.7);
        ctx.lineTo(-124, 22 + tailWave);
        ctx.lineTo(-90, -4 + tailWave * 0.5);
        ctx.quadraticCurveTo(-20, -24, 52, -24);
        ctx.quadraticCurveTo(92, -24, 116, -16);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Eye & pectoral fin detail
        ctx.fillStyle = `rgba(147, 197, 253, ${silhouetteAlpha * 0.65})`;
        ctx.beginPath();
        ctx.arc(70, 5, 2.2, 0, Math.PI * 2);
        ctx.fill();

        if (s.isHero && depth >= 190 && depth <= 990) {
          this.setTargetPosition('whale', px, py - 38 * effectiveScale, true);
        }
      }

      ctx.restore();
    }

    ctx.restore();
  }

  private renderGiantSquid(
    t: number,
    alpha: number,
    mx: number,
    my: number,
    spotlightStrength: number,
    depth: number
  ): void {
    const { ctx, width, height } = this;
    const isMobile = width < 768;
    const sx = (isMobile ? 0.6 : 0.39) * width + Math.sin(t * 0.45) * 20;
    const sy = (isMobile ? 0.33 : 0.28) * height + Math.cos(t * 0.72) * 14;
    const scale = isMobile ? 0.72 : 1.02;

    const dist = Math.hypot(mx - sx, my - sy);
    const beamBoost = clamp(1 - dist / 300, 0, 1) * spotlightStrength;
    const glowAlpha = alpha * (0.58 + beamBoost * 0.42);

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(scale, scale);
    ctx.rotate(-0.14 + Math.sin(t * 0.6) * 0.05);

    // 2 long feeding tentacles + 6 shorter undulating arms extending left/down
    for (let i = -3; i <= 3; i++) {
      const isLongTentacle = i === -2 || i === 2;
      const len = isLongTentacle ? 132 : 76;
      const segs = isLongTentacle ? 6 : 4;
      ctx.strokeStyle = isLongTentacle
        ? `rgba(244, 114, 182, ${glowAlpha * 0.75})`
        : `rgba(56, 189, 248, ${glowAlpha * 0.65})`;
      ctx.lineWidth = isLongTentacle ? 2.4 : 2.0;

      ctx.beginPath();
      ctx.moveTo(-26, i * 4.5);
      let tipX = -26;
      let tipY = i * 4.5;
      for (let s = 1; s <= segs; s++) {
        tipX = -26 - (len / segs) * s;
        tipY = i * (5 + s * 1.6) + Math.sin(t * 2.8 + i * 0.9 + s * 0.7) * (5 + s * 2.6);
        ctx.lineTo(tipX, tipY);
      }
      ctx.stroke();

      if (isLongTentacle) {
        ctx.fillStyle = `rgba(244, 114, 182, ${glowAlpha * 0.9})`;
        ctx.beginPath();
        ctx.ellipse(tipX, tipY, 7, 3.2, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Torpedo mantle & diamond tail fin
    const mantleGrad = ctx.createLinearGradient(-32, 0, 94, 0);
    mantleGrad.addColorStop(0, `rgba(124, 45, 92, ${glowAlpha * 0.88})`);
    mantleGrad.addColorStop(0.55, `rgba(190, 24, 93, ${glowAlpha * 0.75})`);
    mantleGrad.addColorStop(1, `rgba(34, 211, 238, ${glowAlpha * 0.75})`);
    ctx.fillStyle = mantleGrad;
    ctx.strokeStyle = `rgba(244, 114, 182, ${glowAlpha * 0.75})`;
    ctx.lineWidth = 1.4;

    ctx.beginPath();
    ctx.moveTo(-28, -14);
    ctx.quadraticCurveTo(32, -23, 84, -4);
    ctx.lineTo(106, -24);
    ctx.lineTo(118, 0);
    ctx.lineTo(106, 24);
    ctx.lineTo(84, 4);
    ctx.quadraticCurveTo(32, 23, -28, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Oversized dinner-plate Architeuthis eye
    ctx.fillStyle = `rgba(15, 23, 42, ${glowAlpha})`;
    ctx.beginPath();
    ctx.arc(-14, -2, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(103, 232, 249, ${glowAlpha * 0.95})`;
    ctx.beginPath();
    ctx.arc(-12, -3, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    if (depth >= 950 && depth <= 3700) {
      this.setTargetPosition('squid', sx + 12 * scale, sy - 42 * scale, true);
    }
  }

  private renderTitanicWreck(
    t: number,
    alpha: number,
    mx: number,
    my: number,
    spotlightStrength: number
  ): void {
    const { ctx, width, height } = this;
    const isMobile = width < 768;
    const wreckCenterX = isMobile ? width * 0.5 : width * 0.46;
    const wreckBaseY = height * 0.79;

    const dist = Math.hypot(mx - wreckCenterX, my - (wreckBaseY - 40));
    const beamBoost = clamp(1 - dist / 360, 0, 1) * spotlightStrength;
    const vis = alpha * (0.36 + beamBoost * 0.62);

    ctx.save();
    ctx.translate(wreckCenterX, wreckBaseY);
    if (isMobile) ctx.scale(0.76, 0.76);

    const pingPhase = (t * 0.45) % 1;
    ctx.strokeStyle = `rgba(56, 189, 248, ${(1 - pingPhase) * 0.34 * alpha})`;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(0, -24, 95 + pingPhase * 220, 26 + pingPhase * 55, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Bow hull silhouette
    ctx.fillStyle = `rgba(15, 26, 46, ${vis})`;
    ctx.strokeStyle = `rgba(125, 211, 252, ${vis * 0.68})`;
    ctx.lineWidth = 1.5;

    ctx.beginPath();
    ctx.moveTo(-210, 26);
    ctx.lineTo(-195, -24);
    ctx.lineTo(95, -42);
    ctx.lineTo(185, -62);
    ctx.lineTo(148, 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Foremast, bridge railing & anchor hawsepipe
    ctx.beginPath();
    ctx.moveTo(-45, -33);
    ctx.lineTo(-45, -104);
    ctx.moveTo(-45, -82);
    ctx.lineTo(24, -62);
    // Bow rail line
    ctx.moveTo(95, -48);
    ctx.lineTo(184, -67);
    ctx.stroke();

    // Rusticles & portholes catching headlights
    ctx.fillStyle = `rgba(186, 230, 253, ${(0.25 + beamBoost * 0.55) * alpha})`;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(-80 + i * 32, -16 - i * 2.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    this.setTargetPosition('titanic', wreckCenterX + 20, wreckBaseY - 76, true);
  }

  private renderBioluminescentLife(
    t: number,
    dt: number,
    alpha: number,
    mx: number,
    my: number,
    spotlightStrength: number,
    depth: number
  ): void {
    const { ctx, width, height } = this;
    const isMobile = width < 768;
    ctx.save();

    for (const j of this.jellyfish) {
      let jx: number;
      let jy: number;
      if (j.isHero) {
        jx = (isMobile ? 0.44 : 0.42) * width + Math.sin(t * 0.42 + j.phase) * 16;
        jy = (isMobile ? 0.46 : 0.5) * height + Math.cos(t * 0.68) * 14;
      } else {
        j.y -= j.speedY * dt;
        if (j.y < -0.15) j.y = 1.15;
        jx = (j.x + Math.sin(t * 0.45 + j.phase) * 0.025) * width;
        jy = j.y * height;
      }

      const distToCursor = Math.hypot(mx - jx, my - jy);
      const cursorReaction = clamp(1 - distToCursor / 260, 0, 1) * spotlightStrength;
      const pulse = 0.65 + 0.35 * Math.sin(t * 2.1 + j.phase);
      const glowAlpha = alpha * (0.54 + 0.32 * pulse + 0.32 * cursorReaction);
      const jScale = j.scale * (isMobile ? 0.72 : 0.98);

      ctx.save();
      ctx.translate(jx, jy);
      ctx.scale(jScale, jScale);

      // Soft outer aura
      ctx.fillStyle = `${j.hue}26`;
      ctx.beginPath();
      ctx.arc(0, 0, 52 + cursorReaction * 18, 0, Math.PI * 2);
      ctx.fill();

      // Trailing tentacles
      ctx.lineWidth = 1.4;
      for (let k = -2; k <= 2; k++) {
        ctx.strokeStyle =
          k % 2 === 0
            ? `rgba(103, 232, 249, ${glowAlpha * 0.62})`
            : `rgba(232, 121, 249, ${glowAlpha * 0.56})`;
        ctx.beginPath();
        ctx.moveTo(k * 7, 6);
        for (let seg = 1; seg <= 4; seg++) {
          const sy = 6 + seg * 16;
          const sx = k * 8 + Math.sin(t * 3.1 + j.phase + seg * 0.9 + k) * (5 + seg * 2);
          ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }

      const bellW = 24 + Math.sin(t * 2.1 + j.phase) * 3.5;
      const bellH = 19 - Math.sin(t * 2.1 + j.phase) * 2.2;
      const bellGrad = ctx.createRadialGradient(0, -6, 2, 0, 0, bellW);
      bellGrad.addColorStop(0, `rgba(255, 255, 255, ${glowAlpha * 0.9})`);
      bellGrad.addColorStop(0.55, j.hue);
      bellGrad.addColorStop(1, `${j.secondaryHue}55`);

      ctx.fillStyle = bellGrad;
      ctx.globalAlpha = clamp(glowAlpha, 0, 0.95);
      ctx.beginPath();
      ctx.moveTo(-bellW, 6);
      ctx.bezierCurveTo(-bellW, -bellH * 1.4, bellW, -bellH * 1.4, bellW, 6);
      ctx.quadraticCurveTo(0, 12, -bellW, 6);
      ctx.closePath();
      ctx.fill();

      ctx.restore();

      if (j.isHero && depth >= 900 && depth <= 4050) {
        this.setTargetPosition('jellyfish', jx, jy - 46 * jScale, true);
      }
    }

    for (const a of this.anglerfish) {
      let ax: number;
      let ay: number;
      if (a.isHero) {
        ax = (isMobile ? 0.72 : 0.38) * width + Math.cos(t * 0.32 + a.phase) * 16;
        ay = (isMobile ? 0.44 : 0.62) * height + Math.sin(t * 0.9 + a.phase) * 10;
      } else {
        a.x += a.dir * a.speedX * dt;
        if (a.dir === 1 && a.x > 1.15) a.x = -0.15;
        if (a.dir === -1 && a.x < -0.15) a.x = 1.15;
        ax = a.x * width;
        ay = a.y * height + Math.sin(t * 0.9 + a.phase) * 12;
      }

      const distToCursor = Math.hypot(mx - ax, my - ay);
      const spotReveal = clamp(1 - distToCursor / 260, 0, 1) * spotlightStrength;
      const aScale = a.scale * (isMobile ? 0.76 : 1.0);

      ctx.save();
      ctx.translate(ax, ay);
      ctx.scale(a.dir * aScale, aScale);

      const bodyAlpha = alpha * (a.isHero ? 0.5 + spotReveal * 0.45 : 0.18 + spotReveal * 0.68);
      ctx.fillStyle = `rgba(13, 21, 44, ${bodyAlpha})`;
      ctx.strokeStyle = `rgba(103, 232, 249, ${(a.isHero ? 0.35 + spotReveal * 0.45 : spotReveal * 0.45) * alpha})`;
      ctx.lineWidth = 1.3;

      ctx.beginPath();
      ctx.ellipse(0, 0, 40, 28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-36, 0);
      ctx.lineTo(-62, -17);
      ctx.lineTo(-54, 0);
      ctx.lineTo(-62, 17);
      ctx.closePath();
      ctx.fill();

      // Needle teeth & eye
      ctx.strokeStyle = `rgba(226, 232, 240, ${(0.35 + spotReveal * 0.55) * alpha})`;
      ctx.beginPath();
      for (let tooth = 0; tooth < 5; tooth++) {
        const tx = 14 + tooth * 5;
        ctx.moveTo(tx, 14);
        ctx.lineTo(tx + 2, 6);
        ctx.lineTo(tx + 4, 14);
      }
      ctx.stroke();

      ctx.fillStyle = `rgba(186, 230, 253, ${0.75 * alpha})`;
      ctx.beginPath();
      ctx.arc(19, -9, 2.8, 0, Math.PI * 2);
      ctx.fill();

      // Esca lure stalk & glowing orb
      const lureSwingX = 58 + Math.sin(t * 2.2 + a.phase) * 5;
      const lureSwingY = -12 + Math.cos(t * 1.9 + a.phase) * 4;
      ctx.strokeStyle = `rgba(148, 163, 184, ${alpha * 0.65})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(22, -22);
      ctx.quadraticCurveTo(45, -44, lureSwingX, lureSwingY);
      ctx.stroke();

      const lureGlow = ctx.createRadialGradient(
        lureSwingX,
        lureSwingY,
        1,
        lureSwingX,
        lureSwingY,
        24 + spotReveal * 12
      );
      lureGlow.addColorStop(0, `rgba(236, 254, 255, ${alpha * 0.96})`);
      lureGlow.addColorStop(0.28, `rgba(34, 211, 238, ${alpha * 0.8})`);
      lureGlow.addColorStop(1, 'rgba(34, 211, 238, 0)');
      ctx.fillStyle = lureGlow;
      ctx.beginPath();
      ctx.arc(lureSwingX, lureSwingY, 34, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      if (a.isHero && depth >= 1050 && depth <= 4100) {
        this.setTargetPosition('anglerfish', ax, ay - 46 * aScale, true);
      }
    }

    ctx.restore();
  }

  private renderHydrothermalFloor(t: number, dt: number, alpha: number, depth: number): void {
    const { ctx, width, height } = this;
    ctx.save();

    const floorRise = smoothstep(3900, 4800, depth);
    const ridgeBaseY = height - floorRise * 145;

    for (const p of this.ventParticles) {
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.life = 0;
        p.xOffset = (Math.random() - 0.5) * 16;
      }
      const progress = p.life / p.maxLife;
      const vx =
        this.ventPositions[p.ventIndex] * width +
        p.xOffset +
        Math.sin(t * 2.1 + p.ventIndex + progress * 5) * (10 + progress * 24);
      const vy = ridgeBaseY - 26 - progress * 250;

      const plumeAlpha = alpha * (1 - progress) * (0.48 * smoothstep(0, 0.15, progress));
      const rad = p.size * (1 + progress * 2.4);

      ctx.fillStyle = `rgba(249, 136, 36, ${plumeAlpha * 0.62})`;
      ctx.beginPath();
      ctx.arc(vx, vy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = `rgba(6, 9, 18, ${alpha * 0.92})`;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 36) {
      const n =
        Math.sin(x * 0.007 + 1.2) * 32 +
        Math.cos(x * 0.019) * 18 +
        Math.sin(x * 0.043) * 8;
      ctx.lineTo(x, ridgeBaseY - 28 + n);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = `rgba(2, 4, 10, ${alpha})`;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 28) {
      const n = Math.sin(x * 0.011 + 2.8) * 24 + Math.cos(x * 0.031) * 14;
      ctx.lineTo(x, ridgeBaseY + 14 + n);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    for (let idx = 0; idx < this.ventPositions.length; idx++) {
      const vx = this.ventPositions[idx] * width;
      const vy = ridgeBaseY - 18;

      ctx.fillStyle = `rgba(5, 7, 15, ${alpha})`;
      ctx.beginPath();
      ctx.moveTo(vx - 28, height);
      ctx.lineTo(vx - 12, vy);
      ctx.lineTo(vx + 12, vy);
      ctx.lineTo(vx + 30, height);
      ctx.closePath();
      ctx.fill();

      const glow = ctx.createRadialGradient(vx, vy, 2, vx, vy, 84);
      glow.addColorStop(0, `rgba(251, 146, 60, ${alpha * 0.82})`);
      glow.addColorStop(0.45, `rgba(234, 88, 12, ${alpha * 0.32})`);
      glow.addColorStop(1, 'rgba(234, 88, 12, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(vx, vy, 84, 0, Math.PI * 2);
      ctx.fill();

      if (idx === 1 && depth >= 3900 && depth <= 6600) {
        this.setTargetPosition('vent', vx, vy - 54, true);
      }
    }

    ctx.restore();
  }

  private renderDumboOctopus(
    t: number,
    alpha: number,
    mx: number,
    my: number,
    spotlightStrength: number,
    depth: number
  ): void {
    const { ctx, width, height } = this;
    const isMobile = width < 768;
    const dx = (isMobile ? 0.66 : 0.42) * width + Math.sin(t * 0.55) * 18;
    const dy = (isMobile ? 0.34 : 0.38) * height + Math.cos(t * 0.95) * 15;
    const scale = isMobile ? 0.72 : 1.04;

    const dist = Math.hypot(mx - dx, my - dy);
    const beamBoost = clamp(1 - dist / 280, 0, 1) * spotlightStrength;
    const vis = alpha * (0.64 + beamBoost * 0.36);

    const earFlap = Math.sin(t * 3.1) * 0.42;

    ctx.save();
    ctx.translate(dx, dy);
    ctx.scale(scale, scale);
    ctx.rotate(Math.sin(t * 0.8) * 0.08);

    // Soft bioluminescent aura
    ctx.fillStyle = `rgba(251, 146, 60, ${vis * 0.16})`;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fill();

    // Ear-like lateral mantle fins
    ctx.fillStyle = `rgba(253, 186, 116, ${vis * 0.86})`;
    ctx.strokeStyle = `rgba(255, 237, 213, ${vis * 0.58})`;
    ctx.lineWidth = 1.2;

    ctx.save();
    ctx.translate(-14, -14);
    ctx.rotate(-0.45 + earFlap);
    ctx.beginPath();
    ctx.ellipse(-11, 0, 14, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(14, -14);
    ctx.rotate(0.45 - earFlap);
    ctx.beginPath();
    ctx.ellipse(11, 0, 14, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Bell mantle + webbed skirt
    const bellGrad = ctx.createRadialGradient(-4, -10, 3, 0, 0, 32);
    bellGrad.addColorStop(0, `rgba(255, 237, 213, ${vis * 0.95})`);
    bellGrad.addColorStop(0.55, `rgba(251, 146, 60, ${vis * 0.88})`);
    bellGrad.addColorStop(1, `rgba(194, 65, 12, ${vis * 0.78})`);
    ctx.fillStyle = bellGrad;
    ctx.beginPath();
    ctx.moveTo(-22, 14);
    ctx.bezierCurveTo(-24, -22, 24, -22, 22, 14);
    // Scalloped webbed tentacles
    for (let i = 3; i >= -3; i--) {
      const tx = i * 6.5;
      const sway = Math.sin(t * 2.6 + i) * 3;
      ctx.quadraticCurveTo(tx + 3, 25 + sway, tx, 18 + sway * 0.4);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Expressive dark eyes
    ctx.fillStyle = `rgba(15, 23, 42, ${vis})`;
    ctx.beginPath();
    ctx.arc(-8, -2, 3.2, 0, Math.PI * 2);
    ctx.arc(8, -2, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255, 255, 255, ${vis * 0.85})`;
    ctx.beginPath();
    ctx.arc(-7, -3, 1.1, 0, Math.PI * 2);
    ctx.arc(9, -3, 1.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    if (depth >= 4100 && depth <= 6800) {
      this.setTargetPosition('dumbo', dx, dy - 42 * scale, true);
    }
  }

  private renderHadalSnailfish(
    t: number,
    alpha: number,
    mx: number,
    my: number,
    spotlightStrength: number,
    depth: number
  ): void {
    const { ctx, width, height } = this;
    const isMobile = width < 768;
    const sx = (isMobile ? 0.62 : 0.41) * width + Math.cos(t * 0.42) * 18;
    const sy = (isMobile ? 0.33 : 0.42) * height + Math.sin(t * 0.88) * 12;
    const scale = isMobile ? 0.74 : 1.05;

    const dist = Math.hypot(mx - sx, my - sy);
    const beamBoost = clamp(1 - dist / 280, 0, 1) * spotlightStrength;
    const vis = alpha * (0.56 + beamBoost * 0.42);
    const wave = Math.sin(t * 3.4) * 10;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(scale, scale);

    // Translucent ribbon fin & tadpole tail
    const bodyGrad = ctx.createLinearGradient(42, 0, -76, 0);
    bodyGrad.addColorStop(0, `rgba(224, 242, 254, ${vis * 0.85})`);
    bodyGrad.addColorStop(0.45, `rgba(186, 230, 253, ${vis * 0.56})`);
    bodyGrad.addColorStop(1, `rgba(56, 189, 248, ${vis * 0.22})`);

    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = `rgba(186, 246, 255, ${vis * 0.62})`;
    ctx.lineWidth = 1.2;

    ctx.beginPath();
    ctx.moveTo(46, 0);
    ctx.bezierCurveTo(44, -22, 14, -24, -12, -14);
    ctx.quadraticCurveTo(-44, -8 + wave * 0.4, -76, wave);
    ctx.quadraticCurveTo(-44, 12 + wave * 0.4, -12, 16);
    ctx.bezierCurveTo(14, 24, 44, 20, 46, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Visible internal cranium/spine silhouette through translucent flesh
    ctx.strokeStyle = `rgba(241, 245, 249, ${vis * 0.48})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.quadraticCurveTo(-18, wave * 0.25, -56, wave * 0.75);
    ctx.stroke();

    // Fan-like pectoral fin & tiny deep-sea eye
    ctx.fillStyle = `rgba(125, 211, 252, ${vis * 0.45})`;
    ctx.beginPath();
    ctx.ellipse(16, 11, 14, 8, -0.35 + Math.sin(t * 2.8) * 0.25, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(15, 23, 42, ${vis})`;
    ctx.beginPath();
    ctx.arc(32, -4, 2.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    if (depth >= 6600 && depth <= 9800) {
      this.setTargetPosition('snailfish', sx, sy - 38 * scale, true);
    }
  }

  private renderTriesteMarker(
    t: number,
    alpha: number,
    mx: number,
    my: number,
    spotlightStrength: number,
    depth: number
  ): void {
    const { ctx, width, height } = this;
    const isMobile = width < 768;
    const tx = isMobile ? width * 0.54 : width * 0.31;
    const ty = isMobile ? height * 0.36 : height * 0.76;
    const scale = isMobile ? 0.74 : 0.96;

    const dist = Math.hypot(mx - tx, my - ty);
    const beamBoost = clamp(1 - dist / 300, 0, 1) * spotlightStrength;
    const vis = alpha * (0.58 + beamBoost * 0.42);

    ctx.save();
    ctx.translate(tx, ty);
    ctx.scale(scale, scale);

    // Sediment halo under Trieste marker
    const halo = ctx.createRadialGradient(0, 12, 4, 0, 12, 84);
    halo.addColorStop(0, `rgba(34, 211, 238, ${vis * 0.28})`);
    halo.addColorStop(1, 'rgba(2, 6, 23, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 12, 84, 0, Math.PI * 2);
    ctx.fill();

    // Upper cylindrical gasoline buoyancy hull
    ctx.fillStyle = `rgba(15, 23, 42, ${vis * 0.94})`;
    ctx.strokeStyle = `rgba(125, 211, 252, ${vis * 0.72})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-64, -28, 128, 22, 10);
    ctx.fill();
    ctx.stroke();

    // Lower Krupp-steel crew pressure sphere
    ctx.fillStyle = `rgba(30, 41, 59, ${vis * 0.95})`;
    ctx.strokeStyle = `rgba(251, 191, 36, ${vis * 0.78})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 8, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Forward viewport & commemorative marker beacon
    ctx.fillStyle = `rgba(103, 232, 249, ${vis * 0.95})`;
    ctx.beginPath();
    ctx.arc(9, 8, 3.5, 0, Math.PI * 2);
    ctx.fill();

    const beaconPulse = 0.45 + 0.55 * Math.sin(t * 3.4);
    ctx.fillStyle = `rgba(251, 191, 36, ${vis * beaconPulse})`;
    ctx.beginPath();
    ctx.arc(-52, -32, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    if (depth >= 8800 && depth <= 11000) {
      this.setTargetPosition('trieste', tx, ty - 52 * scale, true);
    }
  }

  private renderChallengerTrench(
    t: number,
    alpha: number,
    depth: number,
    mx: number,
    my: number,
    spotlightStrength: number
  ): void {
    const { ctx, width, height } = this;
    ctx.save();

    const narrowFactor = smoothstep(6500, 10800, depth);
    const wallOffset = narrowFactor * Math.min(180, width * 0.14);

    ctx.fillStyle = `rgba(3, 5, 13, ${alpha * 0.94})`;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let y = 0; y <= height; y += 36) {
      const jag = Math.sin(y * 0.015 + 0.5) * 26 + Math.cos(y * 0.04) * 12;
      ctx.lineTo(wallOffset * (0.35 + (y / height) * 0.65) + jag, y);
    }
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(width, 0);
    for (let y = 0; y <= height; y += 36) {
      const jag = Math.cos(y * 0.014 + 1.9) * 26 + Math.sin(y * 0.038) * 12;
      ctx.lineTo(width - wallOffset * (0.35 + (y / height) * 0.65) + jag, y);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    const floorGlow = ctx.createLinearGradient(0, height - 120, 0, height);
    floorGlow.addColorStop(0, 'rgba(6, 182, 212, 0)');
    floorGlow.addColorStop(1, `rgba(14, 116, 144, ${alpha * 0.16})`);
    ctx.fillStyle = floorGlow;
    ctx.fillRect(0, height - 120, width, 120);

    if (spotlightStrength > 0.1) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 1.2);
      ctx.strokeStyle = `rgba(34, 211, 238, ${alpha * 0.09 * pulse})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(mx, my, 120 + pulse * 40, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  private renderMarineSnow(
    t: number,
    dt: number,
    alpha: number,
    mx: number,
    my: number,
    spotlightStrength: number
  ): void {
    const { ctx, width, height } = this;
    ctx.save();

    ctx.fillStyle = `rgba(226, 240, 255, ${alpha * 0.24})`;
    ctx.beginPath();
    const litFlakes: { x: number; y: number; r: number }[] = [];

    for (const flake of this.snowFlakes) {
      flake.y += flake.speedY * dt;
      flake.x += (flake.driftX + Math.sin(t * 0.6 + flake.phase) * 0.004) * dt;

      if (flake.y > 1.03) {
        flake.y = -0.03;
        flake.x = Math.random();
      }
      if (flake.x < -0.02) flake.x = 1.02;
      if (flake.x > 1.02) flake.x = -0.02;

      const fx = flake.x * width;
      const fy = flake.y * height;

      const dist = Math.hypot(mx - fx, my - fy);
      const beamBoost = clamp(1 - dist / 250, 0, 1) * spotlightStrength;

      if (beamBoost > 0.12) {
        litFlakes.push({ x: fx, y: fy, r: flake.r * (1 + beamBoost * 0.4) });
      } else {
        ctx.moveTo(fx + flake.r, fy);
        ctx.arc(fx, fy, flake.r, 0, Math.PI * 2);
      }
    }
    ctx.fill();

    if (litFlakes.length > 0) {
      ctx.fillStyle = `rgba(226, 248, 255, ${alpha * 0.78})`;
      ctx.beginPath();
      for (const f of litFlakes) {
        ctx.moveTo(f.x + f.r, f.y);
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    ctx.restore();
  }

  private renderHeadlightBeams(
    subX: number,
    subY: number,
    subScale: number,
    subTilt: number,
    mx: number,
    my: number,
    strength: number,
    depth: number
  ): void {
    const { ctx, width } = this;
    ctx.save();

    const cosT = Math.cos(subTilt);
    const sinT = Math.sin(subTilt);
    const pods = [
      { ox: 64 * subScale, oy: -12 * subScale },
      { ox: 58 * subScale, oy: 12 * subScale },
    ];

    const aimX = Math.max(subX + 120 * subScale, mx);
    const aimY = my;
    const beamReach = clamp(Math.hypot(aimX - subX, aimY - subY) + 180, 260, Math.max(420, width * 0.56));
    const intensityBoost = depth >= 4000 ? 1.15 : 1.0;

    for (let i = 0; i < pods.length; i++) {
      const pod = pods[i];
      const px = subX + pod.ox * cosT - pod.oy * sinT;
      const py = subY + pod.ox * sinT + pod.oy * cosT;

      const angle = clamp(Math.atan2(aimY - py, aimX - px), -0.78, 0.78);
      const spread = i === 0 ? 0.19 : 0.24;
      const endX = px + Math.cos(angle) * beamReach;
      const endY = py + Math.sin(angle) * beamReach;

      const coneGrad = ctx.createLinearGradient(px, py, endX, endY);
      coneGrad.addColorStop(0, `rgba(207, 250, 254, ${0.26 * strength * intensityBoost})`);
      coneGrad.addColorStop(0.4, `rgba(56, 189, 248, ${0.12 * strength * intensityBoost})`);
      coneGrad.addColorStop(1, 'rgba(8, 145, 178, 0)');

      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.moveTo(px, py - 3 * subScale);
      ctx.lineTo(
        px + Math.cos(angle - spread) * beamReach,
        py + Math.sin(angle - spread) * beamReach
      );
      ctx.lineTo(
        px + Math.cos(angle + spread) * beamReach,
        py + Math.sin(angle + spread) * beamReach
      );
      ctx.lineTo(px, py + 3 * subScale);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  private renderSubmersible(
    t: number,
    dt: number,
    subX: number,
    subY: number,
    subScale: number,
    subTilt: number,
    stressRatio: number
  ): void {
    const { ctx } = this;

    // Update & render stern propeller wash bubbles in canvas space
    ctx.save();
    for (const pb of this.propBubbles) {
      pb.life += dt;
      if (pb.life >= pb.maxLife) {
        pb.life = 0;
        pb.x = subX - 78 * subScale;
        pb.y = subY + (Math.random() - 0.5) * 14 * subScale;
      } else {
        pb.x += pb.vx * dt;
        pb.y += (pb.vy + Math.sin(t * 5 + pb.life * 4) * 8) * dt;
      }
      const alpha = (1 - pb.life / pb.maxLife) * 0.58;
      ctx.strokeStyle = `rgba(186, 246, 255, ${alpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(pb.x, pb.y, pb.r * subScale, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(subX, subY);
    ctx.scale(subScale, subScale);
    ctx.rotate(subTilt);

    // 1. Manipulator arm underneath forward hull
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(22, 24);
    ctx.lineTo(36, 36);
    ctx.lineTo(56, 33 + Math.sin(t * 1.8) * 2.5);
    ctx.stroke();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(56, 33 + Math.sin(t * 1.8) * 2.5);
    ctx.lineTo(63, 29 + Math.sin(t * 1.8) * 2.5);
    ctx.moveTo(56, 33 + Math.sin(t * 1.8) * 2.5);
    ctx.lineTo(63, 37 + Math.sin(t * 1.8) * 2.5);
    ctx.stroke();

    // 2. Dorsal conning fin & beacon
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-18, -22);
    ctx.lineTo(-8, -42);
    ctx.lineTo(14, -40);
    ctx.lineTo(22, -22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dorsal strobe pulse
    const strobe = 0.4 + 0.6 * Math.pow(Math.max(0, Math.sin(t * 3.2)), 4);
    ctx.fillStyle = stressRatio > 0.5 ? `rgba(251, 113, 133, ${strobe})` : `rgba(34, 211, 238, ${strobe})`;
    ctx.beginPath();
    ctx.arc(2, -43, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Glowing cyan thruster plume behind stern shroud
    const thrustPulse = 0.65 + 0.35 * Math.sin(t * 14);
    const thrustGrad = ctx.createLinearGradient(-84, 0, -138, 0);
    thrustGrad.addColorStop(0, `rgba(103, 232, 249, ${0.46 * thrustPulse})`);
    thrustGrad.addColorStop(0.5, `rgba(34, 211, 238, ${0.18 * thrustPulse})`);
    thrustGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = thrustGrad;
    ctx.beginPath();
    ctx.moveTo(-84, -10);
    ctx.lineTo(-142 - thrustPulse * 14, 0);
    ctx.lineTo(-84, 10);
    ctx.closePath();
    ctx.fill();

    // 3. Rear propeller shroud & rotating blades
    ctx.fillStyle = '#091122';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-84, -14, 14, 28, 3);
    ctx.fill();
    ctx.stroke();

    const bladeH = Math.sin(t * 18) * 10;
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-77, -bladeH);
    ctx.lineTo(-77, bladeH);
    ctx.stroke();

    // 4. Main titanium-obsidian bathysphere hull
    const hullGrad = ctx.createLinearGradient(0, -28, 0, 28);
    hullGrad.addColorStop(0, '#334155');
    hullGrad.addColorStop(0.38, '#1e293b');
    hullGrad.addColorStop(1, '#020617');
    ctx.fillStyle = hullGrad;
    ctx.strokeStyle =
      stressRatio > 0.55
        ? `rgba(251, 113, 133, ${0.45 + 0.35 * Math.abs(Math.sin(t * 8))})`
        : stressRatio > 0.05
        ? 'rgba(245, 158, 11, 0.55)'
        : 'rgba(103, 232, 249, 0.52)';
    ctx.lineWidth = 1.6;

    ctx.beginPath();
    ctx.moveTo(-70, 0);
    ctx.bezierCurveTo(-56, -24, -8, -28, 34, -24);
    ctx.bezierCurveTo(64, -21, 76, -8, 76, 2);
    ctx.bezierCurveTo(76, 16, 56, 26, 28, 26);
    ctx.bezierCurveTo(-14, 26, -54, 18, -70, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hull accent band & pressure stress indicators
    ctx.strokeStyle =
      stressRatio > 0.55
        ? 'rgba(251, 113, 133, 0.72)'
        : stressRatio > 0.05
        ? 'rgba(251, 191, 36, 0.65)'
        : 'rgba(34, 211, 238, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-36, 4);
    ctx.lineTo(24, 4);
    ctx.stroke();

    // 5. Acrylic forward cockpit viewport dome with warm cyan telemetry glow
    const domeGrad = ctx.createRadialGradient(48, -4, 2, 46, -2, 20);
    domeGrad.addColorStop(0, 'rgba(224, 249, 255, 0.95)');
    domeGrad.addColorStop(0.45, 'rgba(34, 211, 238, 0.72)');
    domeGrad.addColorStop(1, 'rgba(14, 116, 144, 0.35)');
    ctx.fillStyle = domeGrad;
    ctx.strokeStyle = 'rgba(186, 246, 255, 0.8)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(46, -2, 16, -Math.PI * 0.45, Math.PI * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 6. Dual forward headlight emitter lenses
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(64, -12, 3.2, 0, Math.PI * 2);
    ctx.arc(58, 12, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private renderCursorSpotlightHalo(
    mx: number,
    my: number,
    strength: number,
    depth: number
  ): void {
    const { ctx } = this;
    ctx.save();
    const outerRadius = 250;
    const radGrad = ctx.createRadialGradient(mx, my, 8, mx, my, outerRadius);
    const coreAlpha = 0.16 * strength * (depth > 4000 ? 1.15 : 1.0);
    radGrad.addColorStop(0, `rgba(186, 230, 253, ${coreAlpha})`);
    radGrad.addColorStop(0.4, `rgba(56, 189, 248, ${coreAlpha * 0.4})`);
    radGrad.addColorStop(1, 'rgba(2, 6, 23, 0)');

    ctx.fillStyle = radGrad;
    ctx.beginPath();
    ctx.arc(mx, my, outerRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private renderSonarWaves(dt: number): void {
    if (this.sonarWaves.length === 0) return;
    const { ctx } = this;
    ctx.save();
    for (let i = this.sonarWaves.length - 1; i >= 0; i--) {
      const wave = this.sonarWaves[i];
      wave.radius += 620 * dt;
      const progress = wave.radius / Math.max(1, wave.maxRadius);
      wave.alpha = Math.max(0, 1 - progress);
      if (progress >= 1) {
        this.sonarWaves.splice(i, 1);
        continue;
      }

      ctx.strokeStyle = `rgba(34, 211, 238, ${wave.alpha * 0.72})`;
      ctx.lineWidth = 2.4 - progress * 1.4;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(186, 246, 255, ${wave.alpha * 0.35})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, Math.max(4, wave.radius - 14), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderScannerLock(
    t: number,
    bowX: number,
    bowY: number,
    tx: number,
    ty: number
  ): void {
    const { ctx } = this;
    ctx.save();

    // Dashed telemetry laser from submarine scanner emitter to locked specimen
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.38)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(bowX, bowY);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);

    // Rotating sci-fi HUD scanner ring
    const ringR = 44 + Math.sin(t * 3.5) * 3;
    ctx.translate(tx, ty);
    ctx.rotate(t * 0.95);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
    ctx.lineWidth = 2;
    for (let q = 0; q < 4; q++) {
      const start = (q * Math.PI) / 2 + 0.18;
      const end = ((q + 1) * Math.PI) / 2 - 0.18;
      ctx.beginPath();
      ctx.arc(0, 0, ringR, start, end);
      ctx.stroke();
    }

    ctx.rotate(-t * 1.9);
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, ringR - 9, 0.3, Math.PI - 0.3);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, ringR - 9, Math.PI + 0.3, Math.PI * 2 - 0.3);
    ctx.stroke();

    ctx.restore();
  }
}
