export const MAX_DEPTH_METERS = 11000;
export const EVEREST_HEIGHT_METERS = 8849;
export const WATER_ABOVE_EVEREST_METERS = MAX_DEPTH_METERS - EVEREST_HEIGHT_METERS; // 2151m

export interface DepthKnot {
  progress: number;
  depth: number;
}

// Piecewise knots calibrated across a 700vh scroll journey so every narrative act
// and the 3,800m RMS Titanic milestone align smoothly with the viewport.
export const DEPTH_KNOTS: DepthKnot[] = [
  { progress: 0.0, depth: 0 },
  { progress: 0.17, depth: 200 },
  { progress: 0.35, depth: 1000 },
  { progress: 0.54, depth: 3800 },
  { progress: 0.58, depth: 4000 },
  { progress: 0.77, depth: 6000 },
  { progress: 1.0, depth: 11000 },
];

export interface ChapterDefinition {
  id: string;
  navLabel: string;
  actRoman: string;
  zoneTitle: string;
  depthRangeLabel: string;
  targetDepth: number;
  scrollFraction: number;
}

export const CHAPTERS: ChapterDefinition[] = [
  {
    id: 'sunlight',
    navLabel: '0m Sunlight',
    actRoman: 'Act I',
    zoneTitle: 'The Surface Oasis',
    depthRangeLabel: '0m – 200m · Epipelagic Zone',
    targetDepth: 0,
    scrollFraction: 0.0,
  },
  {
    id: 'twilight',
    navLabel: '200m Twilight',
    actRoman: 'Act II',
    zoneTitle: 'Fading Light',
    depthRangeLabel: '200m – 1,000m · Mesopelagic Zone',
    targetDepth: 250,
    scrollFraction: 0.18,
  },
  {
    id: 'midnight',
    navLabel: '1,000m Midnight',
    actRoman: 'Act III',
    zoneTitle: 'Living Light',
    depthRangeLabel: '1,000m – 4,000m · Bathypelagic Zone',
    targetDepth: 1150,
    scrollFraction: 0.36,
  },
  {
    id: 'abyss',
    navLabel: '4,000m Abyss',
    actRoman: 'Act IV',
    zoneTitle: 'The Alien Floor',
    depthRangeLabel: '4,000m – 6,000m · Abyssopelagic Zone',
    targetDepth: 5050,
    scrollFraction: 0.68,
  },
  {
    id: 'trench',
    navLabel: '11,000m Trench',
    actRoman: 'Act V',
    zoneTitle: 'The Bottom of the World',
    depthRangeLabel: '6,000m – 11,000m · Challenger Deep',
    targetDepth: 11000,
    scrollFraction: 1.0,
  },
];

export interface MilestoneTick {
  depth: number;
  label: string;
  sublabel?: string;
  highlighted?: boolean;
}

export const RULER_MILESTONES: MilestoneTick[] = [
  { depth: 0, label: '0m' },
  { depth: 200, label: '200m' },
  { depth: 1000, label: '1,000m' },
  { depth: 3800, label: '3,800m', sublabel: 'Titanic', highlighted: true },
  { depth: 6000, label: '6,000m' },
  { depth: 11000, label: '11,000m' },
];

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function progressToDepth(progress: number): number {
  const p = clamp(progress, 0, 1);
  for (let i = 0; i < DEPTH_KNOTS.length - 1; i++) {
    const a = DEPTH_KNOTS[i];
    const b = DEPTH_KNOTS[i + 1];
    if (p <= b.progress) {
      const localT = (p - a.progress) / (b.progress - a.progress);
      return lerp(a.depth, b.depth, localT);
    }
  }
  return MAX_DEPTH_METERS;
}

export function depthToProgress(depthMeters: number): number {
  const d = clamp(depthMeters, 0, MAX_DEPTH_METERS);
  for (let i = 0; i < DEPTH_KNOTS.length - 1; i++) {
    const a = DEPTH_KNOTS[i];
    const b = DEPTH_KNOTS[i + 1];
    if (d <= b.depth) {
      const localT = (d - a.depth) / (b.depth - a.depth);
      return lerp(a.progress, b.progress, localT);
    }
  }
  return 1;
}

export interface BathysphereTelemetry {
  depthMeters: number;
  pressureAtm: number;
  waterTempC: number;
  sunlightPct: number;
  spotlightIntensity: number;
  activeChapterId: string;
  zoneName: string;
  nearTitanic: boolean;
}

export function computeTelemetry(rawDepthMeters: number): BathysphereTelemetry {
  const depthMeters = clamp(rawDepthMeters, 0, MAX_DEPTH_METERS);

  // Hydrostatic pressure: 1 ATM at surface + ~1 ATM per 10.009m => 1,100 ATM at 11,000m
  const pressureAtm = 1 + (depthMeters / MAX_DEPTH_METERS) * 1099;

  // Water temperature curve: 26.0°C surface -> 14.0°C at 200m -> 5.0°C at 1,000m -> 2.0°C at 4,000m -> 1.0°C at 11,000m
  let waterTempC = 1.0;
  if (depthMeters <= 200) {
    waterTempC = lerp(26.0, 14.0, smoothstep(0, 200, depthMeters));
  } else if (depthMeters <= 1000) {
    waterTempC = lerp(14.0, 5.0, smoothstep(200, 1000, depthMeters));
  } else if (depthMeters <= 4000) {
    waterTempC = lerp(5.0, 2.0, smoothstep(1000, 4000, depthMeters));
  } else {
    waterTempC = lerp(2.0, 1.0, smoothstep(4000, 11000, depthMeters));
  }

  // Sunlight penetration: 100% at 0m -> ~8% at 150m -> 1% at 250m -> 0% at 1,000m+
  let sunlightPct = 0;
  if (depthMeters < 200) {
    // Exponential drop from 100% to 4% at 200m
    sunlightPct = 100 * Math.exp(-depthMeters / 62.13);
  } else if (depthMeters < 1000) {
    const at200 = 100 * Math.exp(-200 / 62.13); // ~4.0%
    const t = (depthMeters - 200) / 800;
    sunlightPct = at200 * Math.pow(1 - t, 2.8);
    if (sunlightPct < 0.05) sunlightPct = 0;
  } else {
    sunlightPct = 0;
  }

  // Volumetric cursor spotlight activates cleanly around 1,000m
  const spotlightIntensity = smoothstep(820, 1250, depthMeters);

  let activeChapterId = 'sunlight';
  let zoneName = 'Sunlight Zone';
  if (depthMeters >= 6000) {
    activeChapterId = 'trench';
    zoneName = 'Challenger Deep';
  } else if (depthMeters >= 4000) {
    activeChapterId = 'abyss';
    zoneName = 'Abyssal Plain';
  } else if (depthMeters >= 1000) {
    activeChapterId = 'midnight';
    zoneName = 'Midnight Zone';
  } else if (depthMeters >= 200) {
    activeChapterId = 'twilight';
    zoneName = 'Twilight Zone';
  }

  const nearTitanic = depthMeters >= 3400 && depthMeters <= 4100;

  return {
    depthMeters,
    pressureAtm,
    waterTempC,
    sunlightPct,
    spotlightIntensity,
    activeChapterId,
    zoneName,
    nearTitanic,
  };
}

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface OceanPalette {
  top: RGB;
  mid: RGB;
  bottom: RGB;
}

interface PaletteStop {
  depth: number;
  top: RGB;
  mid: RGB;
  bottom: RGB;
}

const PALETTE_STOPS: PaletteStop[] = [
  {
    // Act I: Turquoise to cerulean (#0A4D68 -> #088395)
    depth: 0,
    top: { r: 8, g: 131, b: 149 },
    mid: { r: 10, g: 77, b: 104 },
    bottom: { r: 7, g: 52, b: 82 },
  },
  {
    // Act II: Deep cobalt blue (#051937)
    depth: 250,
    top: { r: 10, g: 66, b: 100 },
    mid: { r: 5, g: 25, b: 55 },
    bottom: { r: 4, g: 17, b: 42 },
  },
  {
    // Act III: Pitch-indigo darkness (#020617)
    depth: 1000,
    top: { r: 5, g: 22, b: 50 },
    mid: { r: 2, g: 6, b: 23 },
    bottom: { r: 1, g: 4, b: 15 },
  },
  {
    // Act IV: Ultra-dark obsidian (#01030A)
    depth: 4000,
    top: { r: 2, g: 6, b: 20 },
    mid: { r: 1, g: 3, b: 10 },
    bottom: { r: 1, g: 2, b: 6 },
  },
  {
    // Act V: Challenger Deep Abyss
    depth: 11000,
    top: { r: 1, g: 3, b: 10 },
    mid: { r: 0, g: 1, b: 5 },
    bottom: { r: 0, g: 0, b: 2 },
  },
];

function lerpRGB(a: RGB, b: RGB, t: number): RGB {
  return {
    r: Math.round(lerp(a.r, b.r, t)),
    g: Math.round(lerp(a.g, b.g, t)),
    b: Math.round(lerp(a.b, b.b, t)),
  };
}

export function interpolateOceanColors(depthMeters: number): OceanPalette {
  const d = clamp(depthMeters, 0, MAX_DEPTH_METERS);
  for (let i = 0; i < PALETTE_STOPS.length - 1; i++) {
    const a = PALETTE_STOPS[i];
    const b = PALETTE_STOPS[i + 1];
    if (d <= b.depth) {
      const t = (d - a.depth) / (b.depth - a.depth);
      return {
        top: lerpRGB(a.top, b.top, t),
        mid: lerpRGB(a.mid, b.mid, t),
        bottom: lerpRGB(a.bottom, b.bottom, t),
      };
    }
  }
  const last = PALETTE_STOPS[PALETTE_STOPS.length - 1];
  return { top: last.top, mid: last.mid, bottom: last.bottom };
}

export function rgbString(c: RGB, alpha = 1): string {
  return alpha >= 1
    ? `rgb(${c.r}, ${c.g}, ${c.b})`
    : `rgba(${c.r}, ${c.g}, ${c.b}, ${alpha})`;
}
