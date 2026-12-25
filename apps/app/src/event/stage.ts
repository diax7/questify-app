/** Which picture of the town a screen shows: the road for a phone, the square for anything wider. */
export type TownShape = "tall" | "wide";

export type Stage = Readonly<{
  shape: TownShape;
  /** The picture's width; its height follows from its shape. */
  width: number;
  /** Where the picture starts in its box. Below zero the box shows less of the sky. */
  top: number;
  /** The height of the box. */
  height: number;
  /** Where the event's name starts in the box. */
  words: number;
  /** How wide the name may get. */
  road: number;
  /** The size of the fennec where nothing is in his way. */
  guide: number;
  /** How far down the button of the next step may reach: whole above the tab bar and the round button that stands out of it. */
  floor: number;
  /** A phone so low that the town gives up some of its sky and road, and the card of the next step keeps together. */
  low: boolean;
}>;

/** From this width on, the page no longer touches the edges of the screen. */
export const WIDE_FROM = 600;
/** The space on both sides of the content, and the widest it gets. */
export const PAGE = 18;
export const WIDEST = 1120;

export const heightOf = (shape: TownShape, width: number): number =>
  Math.round(shape === "tall" ? (width * 16) / 9 : width / 2);

/** On the road the name keeps to the middle and stays between the two lamps beside it, as shares of the picture's width. */
export const LAMPS = { left: 0.263, right: 0.82 } as const;
const ROAD = 1 - 2 * LAMPS.left;
/** Over the square nothing stands beside it; a longer line would only read badly. */
const SKY = 620;

/** What stands at the bottom: the tab bar without the phone's own edge, its round button over it, and air above that. */
const BAR = { line: 69, button: 16, air: 12 } as const;

/** The space between the event's facts and the ears of the fennec. */
export const OVER_GUIDE = 12;
/** A usual evening: two lines of the name with the facts under them, and the card down to the end of its button. */
const USUAL = { words: 107, card: 196 } as const;
/** The fennec of a low phone, and the smallest one: below that nobody would know him. */
const GUIDE = { low: 84, least: 54 } as const;
/** What a low phone gives up: of the road between the gate and the name, and of the sky over the gate. */
const SPARE = { road: 12, sky: 32 } as const;

const within = (value: number, least: number, most: number) =>
  Math.round(Math.min(most, Math.max(least, value)));

/** The town on a phone held upright. */
function tall(
  { width, height }: Readonly<{ width: number; height: number }>,
  safeTop: number,
  safeBottom: number,
): Stage {
  const picture = heightOf("tall", width);
  const floor = height - BAR.line - Math.max(4, safeBottom) - BAR.button - BAR.air;
  const start = safeTop + 20 + Math.round(picture * 0.262);
  // On a low phone the name moves up the road, and then the town itself up into its sky, as far as the button needs it.
  const missing = start + USUAL.words + OVER_GUIDE + GUIDE.low + USUAL.card - floor;
  const short = within(missing, 0, SPARE.road + SPARE.sky);
  const top = safeTop + 20 - Math.max(0, short - SPARE.road);
  return {
    shape: "tall",
    width,
    top,
    height: top + picture,
    words: start - short,
    road: Math.floor(width * ROAD),
    guide: within(height * 0.17, GUIDE.low, 150),
    floor,
    low: missing > 0,
  };
}

/** Lays the town out for a window. `safeTop` and `safeBottom` are what the phone keeps for itself at its edges. */
export function stageFor(
  window: Readonly<{ width: number; height: number }>,
  safeTop: number,
  safeBottom = 0,
): Stage {
  if (window.width < WIDE_FROM) return tall(window, safeTop, safeBottom);
  const width = Math.min(window.width, WIDEST) - PAGE * 2;
  const picture = heightOf("wide", width);
  const height = within(picture, 300, 480);
  return {
    shape: "wide",
    width,
    top: height - picture,
    height,
    words: 18,
    road: Math.min(SKY, width - PAGE * 2),
    guide: within(height * 0.33, 100, 158),
    floor: window.height,
    low: false,
  };
}

/**
 * How large the fennec stands between the words over him and the card under him. He gives way, so the button of the next
 * step is whole in view, and leaves before he gets too small to know. Where the bar would cover the button without him
 * too, such as with very large letters, he stays. `words` and `card` are the measured heights, the card's down to the end
 * of its button; until they are known, those of a usual evening.
 */
export function guideIn(
  { shape, words: from, guide, floor }: Stage,
  words: number = USUAL.words,
  card: number = USUAL.card,
): number {
  if (shape === "wide") return guide;
  const room = Math.floor(floor - from - words - OVER_GUIDE - card);
  if (room < -(BAR.button + BAR.air)) return GUIDE.low;
  return room < GUIDE.least ? 0 : Math.min(guide, room);
}
