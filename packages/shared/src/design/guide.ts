/** A place inside the square a picture is drawn in, in parts of its side. */
export type GuideSpot = Readonly<{ x: number; y: number; width: number; height: number }>;

/**
 * The fennec blinks: `lids-<pose>` holds only its closed eyes, and this is where they lie on the open picture. The two
 * belong together, so a pose that is drawn again needs new lids (`scripts/trail-art.test.ts` compares them).
 */
export const GUIDE_LIDS = {
  stand: { x: 0.3491, y: 0.2875, width: 0.29821, height: 0.10179 },
  wave: { x: 0.35804, y: 0.26964, width: 0.29643, height: 0.10714 },
  point: { x: 0.35892, y: 0.2625, width: 0.29464, height: 0.12857 },
  lantern: { x: 0.38482, y: 0.275, width: 0.30714, height: 0.10714 },
  wait: { x: 0.38214, y: 0.33036, width: 0.33571, height: 0.15 },
  read: { x: 0.3384, y: 0.35893, width: 0.35, height: 0.14821 },
  coffee: { x: 0.37054, y: 0.28036, width: 0.31607, height: 0.12321 },
  gift: { x: 0.39018, y: 0.27857, width: 0.28928, height: 0.13036 },
  crown: { x: 0.37053, y: 0.2625, width: 0.29107, height: 0.0875 },
  offline: { x: 0.29286, y: 0.2375, width: 0.31786, height: 0.09643 },
  lost: { x: 0.325, y: 0.28036, width: 0.29107, height: 0.12679 },
  repair: { x: 0.33393, y: 0.34107, width: 0.325, height: 0.15714 },
  guard: { x: 0.35357, y: 0.28214, width: 0.3, height: 0.12679 },
} as const satisfies Readonly<Record<string, GuideSpot>>;

export type BlinkingPose = keyof typeof GUIDE_LIDS;

export const blinks = (pose: string): pose is BlinkingPose => Object.hasOwn(GUIDE_LIDS, pose);
