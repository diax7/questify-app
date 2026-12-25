import { PAGE } from "#src/event/stage.ts";
import { linesOf, NAME_ROOM } from "#src/event/town-name.ts";

/** The painting of the crossroads in its own points: the same place by night, at dusk and by day. */
export const PAINTING = { width: 2400, height: 1200 } as const;
/** The lantern in the open gate: the one light of the page, which says that an event is on. */
export const GATE = { x: 1293, y: 625 } as const;
/**
 * What the page looks at: its middle in the painting, and the room its words need in the sky (two lines of a name with its
 * facts, one line alone, or nothing). The open gate; that gate when nothing could be read; the signpost with the gate behind
 * it; the roads that go on.
 */
const VIEWS = {
  gate: { x: 1287, words: 103 },
  shut: { x: 1287, words: 25 },
  signpost: { x: 1060, words: 61 },
  roads: { x: 1690, words: 17 },
} as const;
export type Looks = keyof typeof VIEWS;
/** Where the fennec stands: on the sand beside the signpost, so that its finger ends at the post. */
const GUIDE = 838;
/** Where the arch of the gate begins, and where the sand before it is wide enough to lay a card on. */
const ARCH = 470;
const SAND = 745;

/** The page's header, and the bar at the bottom with the scan button that stands out of it. */
export const BAR = 60;
const DOCK = 84;
/** The first card without its picture: its edges, the air between and the button. */
const CARD = 96;
/** The least height of its picture, and what is left of it on a small phone under a note that has to be read first. */
const COVER = { least: 104, strip: 46 } as const;
/** A `Note`: its edges with the air under it, what stands beside its words, and how they are set. */
const NOTE = { edges: 38, beside: 62, size: 16, line: 25 } as const;
/** The widest the first card and the whole column get. */
export const FIRST = 480;
export const COLUMN = 640;

export type Road = Readonly<{
  /** The painting's box in the page: how far from the left it begins, which is the same in both languages. Its top lies
   * above the page: there is more sky than anyone needs. */
  x: number;
  top: number;
  width: number;
  height: number;
  scale: number;
  /** Where the words start, and how wide a line of them may get. */
  words: number;
  room: number;
  /** Where the first card lies on the sand. */
  card: number;
  /** How high the event's picture stands in that card. */
  cover: number;
  /** The fennec's box: its feet are on the sand right behind the card. */
  guide: Readonly<{ x: number; top: number; size: number }>;
}>;

const within = (value: number, least: number, most: number) =>
  Math.round(Math.min(most, Math.max(least, value)));

/** The room the notes between the gate and the first card take in a window this wide. */
export function notesRoom(texts: readonly string[], across: number, fontScale: number): number {
  const room = (Math.min(across - PAGE * 2, FIRST) - NOTE.beside) / (NOTE.size * fontScale);
  const heightOf = (text: string) => NOTE.edges + NOTE.line * fontScale * linesOf(text, room);
  return Math.ceil(texts.reduce((sum, text) => sum + heightOf(text), 0));
}

/**
 * Lays the crossroads out for a window, from the smallest phone up: the words in the sky, the lit gate under them, and on
 * the sand before it the first card, so high that its button stands in view above the bar. Under `notes` as high as these
 * its picture gives way.
 */
export function roadFor(
  window: Readonly<{ width: number; height: number }>,
  safe: Readonly<{ top: number; bottom: number }>,
  looks: Looks,
  notes = 0,
): Road {
  const { width: across, height: down } = window;
  // Half of the painting on a usual phone; a wide window needs enough of it to be filled from side to side.
  const scale = Math.max(within((across / 780) * 100, 45, 56) / 100, across / 2220);
  const words = safe.top + BAR + 3;
  const top = Math.round(words + VIEWS[looks].words - ARCH * scale);
  const card = Math.round(top + SAND * scale);
  const inside = Math.min(across - PAGE * 2, FIRST) - 24;
  const rest = down - DOCK - safe.bottom - card - CARD - notes;
  const least = notes === 0 ? COVER.least : COVER.strip;
  const width = Math.round(PAINTING.width * scale);
  const x = within(across / 2 - VIEWS[looks].x * scale, across - width, 0);
  const guide = within(Math.min(across * 0.375, card - words - 34), 96, 168);
  return {
    x,
    top,
    width,
    height: Math.round(PAINTING.height * scale),
    scale,
    words,
    room: Math.min(across - PAGE * 2, 620),
    card,
    cover: within(rest, least, Math.min(inside * 0.56, 230)),
    guide: {
      x: Math.round(x + GUIDE * scale - guide / 2),
      top: Math.round(card - guide * 0.965),
      size: guide,
    },
  };
}

/** From the largest type to the smallest, with how many lines of it look well; the last one is taken when none fits. */
const STEPS = [
  { size: 29, lines: 1 },
  { size: 23, lines: 2 },
  { size: 19, lines: 2 },
  { size: 17, lines: 3 },
  { size: 15, lines: 3 },
  { size: 13, lines: 4 },
] as const;

/** The most lines the name gets: one more than planned, for words that turn out wider than was thought. */
export const LINES = 5;

/** The type of an event's name in the sky, so it stays over its gate whatever an organizer calls the event. */
export function roadName(name: string, road: Pick<Road, "room">, fontScale: number) {
  const larger = Math.min(NAME_ROOM, Math.max(1, fontScale));
  const { size } =
    STEPS.find((step) => linesOf(name, road.room / (step.size * larger)) <= step.lines) ??
    STEPS[STEPS.length - 1] ??
    STEPS[0];
  return { fontSize: size, lineHeight: Math.round(size * 1.34) };
}
