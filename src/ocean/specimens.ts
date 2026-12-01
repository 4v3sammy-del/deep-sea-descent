import { clamp } from './telemetry';

export type SpecimenId =
  | 'dolphin'
  | 'turtle'
  | 'manta'
  | 'whale'
  | 'jellyfish'
  | 'squid'
  | 'anglerfish'
  | 'titanic'
  | 'vent'
  | 'dumbo'
  | 'snailfish'
  | 'trieste';

export interface SpecimenInfo {
  id: SpecimenId;
  code: string;
  name: string;
  scientificName: string;
  zoneLabel: string;
  landmarkDepth: number;
  depthRange: string;
  pressureTolerance: string;
  minDepth: number;
  maxDepth: number;
  fact: string;
}

export const SPECIMENS: SpecimenInfo[] = [
  {
    id: 'dolphin',
    code: 'BIO-01',
    name: 'Bottlenose Dolphin Pod',
    scientificName: 'Tursiops truncatus',
    zoneLabel: 'Sunlight Zone',
    landmarkDepth: 60,
    depthRange: '0m – 200m',
    pressureTolerance: 'Up to 30 ATM',
    minDepth: 0,
    maxDepth: 260,
    fact: 'Hunts in coordinated epipelagic pods using high-frequency echolocation clicks capable of resolving fish size through sunlit surf.',
  },
  {
    id: 'turtle',
    code: 'BIO-02',
    name: 'Green Sea Turtle',
    scientificName: 'Chelonia mydas',
    zoneLabel: 'Sunlight Zone',
    landmarkDepth: 150,
    depthRange: '0m – 180m',
    pressureTolerance: 'Up to 19 ATM',
    minDepth: 0,
    maxDepth: 240,
    fact: 'Slows its heart rate to one beat every few minutes during dives, conserving oxygen while grazing sunlit seagrass and pelagic jellyfish.',
  },
  {
    id: 'manta',
    code: 'BIO-03',
    name: 'Giant Oceanic Manta Ray',
    scientificName: 'Mobula birostris',
    zoneLabel: 'Twilight Zone',
    landmarkDepth: 380,
    depthRange: '180m – 1,000m',
    pressureTolerance: 'Up to 100 ATM',
    minDepth: 160,
    maxDepth: 960,
    fact: 'Spans up to 7 meters across and dives deep into the mesopelagic scattering layer each day to feast on migrating krill and lanternfish.',
  },
  {
    id: 'whale',
    code: 'BIO-04',
    name: 'Diving Sperm Whale',
    scientificName: 'Physeter macrocephalus',
    zoneLabel: 'Twilight Zone',
    landmarkDepth: 850,
    depthRange: '200m – 1,200m',
    pressureTolerance: 'Up to 220 ATM',
    minDepth: 190,
    maxDepth: 990,
    fact: 'Collapses its flexible ribcage under extreme pressure and redirects blood solely to heart and brain while hunting squid in dark canyons.',
  },
  {
    id: 'jellyfish',
    code: 'BIO-05',
    name: 'Bioluminescent Crown Jellyfish',
    scientificName: 'Atolla wyvillei',
    zoneLabel: 'Midnight Zone',
    landmarkDepth: 1500,
    depthRange: '1,000m – 4,000m',
    pressureTolerance: 'Up to 400 ATM',
    minDepth: 900,
    maxDepth: 4050,
    fact: 'When startled by a predator, flashes a rotating ring of neon-cyan bioluminescence known as a burglar alarm to attract an even larger hunter.',
  },
  {
    id: 'squid',
    code: 'BIO-06',
    name: 'Colossal Architeuthis Squid',
    scientificName: 'Architeuthis dux',
    zoneLabel: 'Midnight Zone',
    landmarkDepth: 2400,
    depthRange: '1,000m – 3,600m',
    pressureTolerance: 'Up to 360 ATM',
    minDepth: 950,
    maxDepth: 3700,
    fact: 'Possesses dinner-plate-sized eyes—the largest in the animal kingdom—tuned to detect faint bioluminescent disturbances caused by sperm whales.',
  },
  {
    id: 'anglerfish',
    code: 'BIO-07',
    name: 'Abyssal Anglerfish',
    scientificName: 'Melanocetus johnsonii',
    zoneLabel: 'Lower Midnight Zone',
    landmarkDepth: 3100,
    depthRange: '1,200m – 4,000m',
    pressureTolerance: 'Up to 400 ATM',
    minDepth: 1050,
    maxDepth: 4100,
    fact: 'Cultivates symbiotic bioluminescent Vibrio bacteria inside its forehead esca lure, dangling a living star centimeters in front of needle teeth.',
  },
  {
    id: 'titanic',
    code: 'WRC-3800',
    name: 'RMS Titanic Bow Wreckage',
    scientificName: '41°43′N 49°56′W · Hull Section',
    zoneLabel: 'Lower Midnight Zone',
    landmarkDepth: 3800,
    depthRange: '3,800m Resting Depth',
    pressureTolerance: '381 ATM Static Load',
    minDepth: 3250,
    maxDepth: 4250,
    fact: 'Sheared upright upon impact in April 1912 and now hosts iron-consuming Halomonas titanicae microbes sculpting fragile rusticles across the hull.',
  },
  {
    id: 'vent',
    code: 'GEO-09',
    name: 'Black Smoker Hydrothermal Vents',
    scientificName: 'Sulfidic Mineral Chimneys',
    zoneLabel: 'Abyssal Plain',
    landmarkDepth: 4900,
    depthRange: '4,000m – 6,000m',
    pressureTolerance: 'Up to 600 ATM · 400°C Plume',
    minDepth: 3900,
    maxDepth: 6600,
    fact: 'Superheated mineral water prevents boiling only under crushing abyssal pressure, fueling chemosynthetic tube worms and vent shrimp without sunlight.',
  },
  {
    id: 'dumbo',
    code: 'BIO-10',
    name: 'Dumbo Octopus',
    scientificName: 'Grimpoteuthis bathynectes',
    zoneLabel: 'Abyssal Plain',
    landmarkDepth: 5800,
    depthRange: '4,100m – 6,800m',
    pressureTolerance: 'Up to 680 ATM',
    minDepth: 4100,
    maxDepth: 6800,
    fact: 'Flaps two ear-like mantle fins to hover effortlessly above abyssal silt, swallowing benthic crustaceans whole without an ink sac.',
  },
  {
    id: 'snailfish',
    code: 'BIO-11',
    name: 'Mariana Hadal Snailfish',
    scientificName: 'Pseudoliparis swirei',
    zoneLabel: 'Hadal Trench',
    landmarkDepth: 8100,
    depthRange: '6,600m – 9,800m',
    pressureTolerance: 'Up to 820 ATM',
    minDepth: 6600,
    maxDepth: 9800,
    fact: 'The deepest vertebrate known to science—its translucent body lacks swim bladders and uses TMAO osmolytes to keep proteins folded under crushing load.',
  },
  {
    id: 'trieste',
    code: 'EXP-1960',
    name: '1960 Trieste Bathyscaphe Marker',
    scientificName: 'Jacques Piccard & Don Walsh · Challenger Deep',
    zoneLabel: 'Hadal Trench',
    landmarkDepth: 10916,
    depthRange: '10,916m Trench Floor',
    pressureTolerance: '1,092 ATM Titanium Sphere',
    minDepth: 8800,
    maxDepth: 11000,
    fact: 'On January 23, 1960, the Swiss-designed bathyscaphe Trieste reached Challenger Deep, illuminating a living flatfish at the bottom of Earth’s crust.',
  },
];

export const TOTAL_SPECIMENS = SPECIMENS.length; // 12

const SPECIMEN_MAP = new Map<SpecimenId, SpecimenInfo>(SPECIMENS.map((s) => [s.id, s]));

export function getSpecimenById(id: SpecimenId): SpecimenInfo {
  const item = SPECIMEN_MAP.get(id);
  if (!item) {
    throw new Error(`Unknown specimen id: ${id}`);
  }
  return item;
}

export function getVisibleSpecimens(depthMeters: number): SpecimenInfo[] {
  return SPECIMENS.filter((s) => depthMeters >= s.minDepth && depthMeters <= s.maxDepth);
}

export type PressureStressLevel = 'nominal' | 'elevated' | 'critical';

export interface PressureStressState {
  level: PressureStressLevel;
  stressRatio: number; // 0 below 6000m -> 1 at 11000m
  warningText: string | null;
}

export function getPressureStressState(depthMeters: number): PressureStressState {
  const d = clamp(depthMeters, 0, 11000);
  if (d < 6000) {
    return {
      level: 'nominal',
      stressRatio: 0,
      warningText: null,
    };
  }
  const stressRatio = clamp((d - 6000) / 5000, 0, 1);
  if (d >= 8500) {
    return {
      level: 'critical',
      stressRatio,
      warningText: `PRESSURE WARNING: ${Math.round(1 + (d / 11000) * 1099).toLocaleString('en-US')} ATM`,
    };
  }
  return {
    level: 'elevated',
    stressRatio,
    warningText: 'HULL STRESS ELEVATED',
  };
}

export interface MissionDebriefRank {
  rank: string;
  badgeCode: string;
  summary: string;
}

export function getMissionDebriefRank(loggedCount: number): MissionDebriefRank {
  const count = clamp(Math.round(loggedCount), 0, TOTAL_SPECIMENS);
  if (count >= 12) {
    return {
      rank: 'Master Hadal Oceanographer',
      badgeCode: 'RANK S · 12/12 CATALOGED',
      summary: 'Complete biological and geological manifest secured from sunlit surface to Challenger Deep.',
    };
  }
  if (count >= 9) {
    return {
      rank: 'Senior Abyssal Researcher',
      badgeCode: `RANK A · ${count}/12 CATALOGED`,
      summary: 'Exceptional multi-zone survey; only a handful of elusive deep-ocean targets remain unlogged.',
    };
  }
  if (count >= 5) {
    return {
      rank: 'Mesopelagic Expedition Specialist',
      badgeCode: `RANK B · ${count}/12 CATALOGED`,
      summary: 'Solid pelagic telemetry recorded across the descent. Scan remaining reticles to complete the manifest.',
    };
  }
  if (count >= 1) {
    return {
      rank: 'Bathysphere Recon Scout',
      badgeCode: `RANK C · ${count}/12 CATALOGED`,
      summary: 'Initial specimens logged. Revisit zones and click SCAN targets to expand your field catalog.',
    };
  }
  return {
    rank: 'Surface Observer',
    badgeCode: 'RANK D · 0/12 CATALOGED',
    summary: 'Reached Challenger Deep without locking targets. Click SCAN reticles along the water column to log specimens.',
  };
}
