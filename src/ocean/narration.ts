export type NarrationSegmentId =
  | 'sunlight'
  | 'twilight'
  | 'midnight'
  | 'titanic'
  | 'abyss'
  | 'trench';

export interface NarrationSegment {
  id: NarrationSegmentId;
  sectionElementId: string;
  label: string;
  script: string;
}

export const NARRATION_SEGMENTS: NarrationSegment[] = [
  {
    id: 'sunlight',
    sectionElementId: 'act-sunlight',
    label: 'Act I · Sunlight Zone',
    script:
      'Act One. Zero to two hundred meters. Where the ocean breathes. Suspended just beneath the waves lies a sunlit ceiling of turquoise water. Although this narrow band accounts for less than two percent of the ocean’s total depth, nearly ninety percent of all marine life thrives here—powered by solar energy and microscopic phytoplankton generating half of the oxygen on Earth.',
  },
  {
    id: 'twilight',
    sectionElementId: 'act-twilight',
    label: 'Act II · Twilight Zone',
    script:
      'Act Two. Two hundred to one thousand meters. The great nightly migration. Below two hundred meters, photosynthesis collapses. Sunlight fades to a faint cobalt whisper of just one percent, and water temperatures plunge toward five degrees Celsius. Yet each dusk, billions of deep-sea fish, squid, and crustaceans ascend toward the surface under cover of darkness—executing the largest animal migration on the planet.',
  },
  {
    id: 'midnight',
    sectionElementId: 'act-midnight',
    label: 'Act III · Midnight Zone',
    script:
      'Act Three. One thousand to four thousand meters. In total darkness, creatures make their own stars. No ray of sunlight has ever penetrated this indigo void. Under crushing four hundred atmospheres of pressure, over seventy-five percent of deep-sea animals synthesize their own bioluminescent light—flashing cyan, violet, and magenta beacons to lure prey, confuse predators, or signal mates across the dark.',
  },
  {
    id: 'titanic',
    sectionElementId: 'milestone-titanic',
    label: '3,800m · RMS Titanic',
    script:
      'Three thousand eight hundred meters. R.M.S. Titanic resting depth. Resting in perpetual darkness beneath three hundred eighty atmospheres of pressure, the bow of the Titanic lies on the abyssal continental rise—far deeper than sunlight can ever reach.',
  },
  {
    id: 'abyss',
    sectionElementId: 'act-abyss',
    label: 'Act IV · Abyssal Plain',
    script:
      'Act Four. Four thousand to six thousand meters. Life without the sun. Across these near-freezing volcanic plains, sustenance arrives as silent flakes of organic marine snow drifting down from miles above. Yet along tectonic fissures, superheated hydrothermal vents erupt with mineral-rich plumes—anchoring thriving ecosystems powered entirely by chemosynthesis instead of sunlight.',
  },
  {
    id: 'trench',
    sectionElementId: 'act-trench',
    label: 'Act V · Challenger Deep',
    script:
      'Act Five. Eleven thousand meters. The bottom of the world. At the floor of the Mariana Trench, Earth’s crust plunges eleven thousand meters beneath the Pacific. Drop Mount Everest onto this abyssal bedrock, and over two kilometers of pitch-black water would still roll above its snow-covered summit. In nineteen sixty, Jacques Piccard and Don Walsh descended here aboard the bathysphere Trieste—visited by fewer humans than have walked on the Moon.',
  },
];

const SEGMENT_BY_ID = new Map<NarrationSegmentId, NarrationSegment>(
  NARRATION_SEGMENTS.map((seg) => [seg.id, seg])
);

export function getNarrationSegment(id: NarrationSegmentId): NarrationSegment {
  const seg = SEGMENT_BY_ID.get(id);
  if (!seg) {
    throw new Error(`Unknown narration segment: ${id}`);
  }
  return seg;
}

export function isValidNarrationSegmentId(value: unknown): value is NarrationSegmentId {
  return typeof value === 'string' && SEGMENT_BY_ID.has(value as NarrationSegmentId);
}

export function selectNarrationSegmentForDepth(depthMeters: number): NarrationSegmentId {
  if (depthMeters < 180) return 'sunlight';
  if (depthMeters < 950) return 'twilight';
  if (depthMeters < 3350) return 'midnight';
  if (depthMeters < 3950) return 'titanic';
  if (depthMeters < 6500) return 'abyss';
  return 'trench';
}

export function getNextNarrationSegmentId(
  currentId: NarrationSegmentId
): NarrationSegmentId | null {
  const idx = NARRATION_SEGMENTS.findIndex((seg) => seg.id === currentId);
  if (idx < 0 || idx >= NARRATION_SEGMENTS.length - 1) return null;
  return NARRATION_SEGMENTS[idx + 1].id;
}
