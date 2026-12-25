import { EXPEDITION as c } from "@questify/shared";
import type { ArtName } from "#src/art/registry.ts";
import { UNITS } from "#src/story/finish-view.ts";
import type { Middle } from "#src/story/scene.ts";
import { ASIDE, HILLS, archIn, trailTo, type Hung, type Room } from "#src/story/sky.ts";

/** Where a thing lies on the painting, in units (`finish-view.ts`): its top left corner and its size. */
type Box = Readonly<{ x: number; y: number; width: number; height: number }>;

/** A round that a character stands in: what reaches over its edge is not seen. */
export type Round = Readonly<{ x: number; y: number; size: number }>;

export type DrawnArt = Box &
  Readonly<{
    kind: "art";
    art: ArtName;
    /** It fills its box, whatever shape that is; otherwise it stands in it whole. */
    stretch?: boolean;
    opacity?: number;
    within?: Round;
  }>;

export type DrawnPlate = Box &
  Readonly<{ kind: "plate"; color: string; edge: string; radius: number }>;

export type DrawnText = Box &
  Readonly<{
    kind: "text";
    text: string;
    font: "heading" | "label" | "body";
    size: number;
    line: number;
    /** It gets smaller, and then loses its end, before it takes more lines than these. */
    lines: number;
    color: string;
    /** Where the lines stand when there are fewer of them than the box has room for. */
    stands: "top" | "middle" | "foot";
  }>;

/**
 * What a picture is made of, from the back to the front. One list has two hands that draw it: the app's own views, which a
 * phone captures, and the browser's canvas.
 */
export type Drawn = DrawnArt | DrawnPlate | DrawnText;

/** The names of the app's fonts, for the three kinds of words in a picture. */
export type PictureFonts = Readonly<Record<DrawnText["font"], string>>;

/** Words in the middle of the picture, in a column of its own width. */
type Look = Pick<DrawnText, "font" | "size" | "line" | "color">;

const words = (
  text: string,
  { y, width, height }: Readonly<{ y: number; width: number; height: number }>,
  look: Look & Partial<DrawnText>,
): DrawnText => ({
  kind: "text",
  text,
  x: (UNITS.width - width) / 2,
  y,
  width,
  height,
  lines: 1,
  stands: "middle",
  ...look,
});

const art = (name: ArtName, { x, y, size }: Hung): DrawnArt => ({
  kind: "art",
  art: name,
  x: x - size / 2,
  y: y - size / 2,
  width: size,
  height: size,
});

/** How large a place is written, by how many digits it has, in heights of its room. */
const digits = (number: string): number => [1, 0.92, 0.62][number.length - 1] ?? 0.46;

/** The number of a place, with its middle at a spot, in a room twice as wide as it is high. */
export const placeAt = (number: string, { x, y, size }: Hung): DrawnText => ({
  kind: "text",
  text: number,
  x: x - size,
  y: y - size / 2,
  width: 2 * size,
  height: size,
  font: "heading",
  size: size * digits(number),
  line: size,
  lines: 1,
  color: c.gleam,
  stands: "middle",
});

/** A lit lantern in its own light, which is fainter where many hang close to each other. */
const lantern = (spot: Hung, shine: number): readonly Drawn[] => [
  { ...art("light-lantern", { ...spot, size: spot.size * 4 }), opacity: shine },
  art("lantern-lit", spot),
];

export type PictureSouvenir = Readonly<{
  /** Drawn around the middle of nothing, and how high that is. */
  look: readonly Drawn[];
  high: number;
  presentedBy: string | null;
}>;

/** What a picture says, about nobody but whoever posts it. */
export type Told = Readonly<{
  /** What the evening came to: the medal, the place, or how many lanterns were lit. */
  middle: Extract<Middle, "medal" | "number" | "lantern" | "nothing">;
  art: ArtName | null;
  number: string | null;
  heading: string;
  /** How many lanterns were lit, under a medal or a place; null where there were none, or the heading says it. */
  lit: string | null;
  lanterns: number;
  title: string;
  /** The day and the city. */
  where: string;
  souvenir: PictureSouvenir | null;
}>;

/** One part of the column in the middle: the air over it, how high it is, and what is drawn from a height on. */
type Block = Readonly<{ over: number; high: number; draw: (y: number) => readonly Drawn[] }>;

/** How wide a letter is on average, in heights of the letters: measured on the app's own fonts, the wider language. */
const LETTER = 0.49;

/** How many lines of this width a text needs; a line that breaks is never quite full. */
function linesFor(text: string, size: number, width: number): number {
  const wide = Array.from(text).length * LETTER * size;
  return wide <= width ? 1 : Math.ceil((wide * 1.08) / width);
}

/** Words of one look under what stands above them: as many lines as they need, up to `most`. */
function lines(text: string, over: number, width: number, look: Look, most = 1): Block {
  const needed = Math.min(most, linesFor(text, look.size, width));
  const high = needed * look.line;
  return {
    over,
    high,
    draw: (y) => [words(text, { y, width, height: high }, { ...look, lines: needed })],
  };
}

/** The event: a name that is longer gets smaller letters, and then more lines. */
const NAMED = [
  [23, 31, 1],
  [20, 27, 2],
  [17, 23, 3],
] as const;

function named(title: string, width: number): Block {
  const fits = NAMED.find(([size, , most]) => linesFor(title, size, width) <= most) ?? NAMED[2];
  const [size, line, most] = fits;
  return lines(title, 12, width, { font: "heading", color: c.cream, size, line }, most);
}

/** The highest and the lowest anything stands that has something to say, and how large the first of it is. */
const FROM = 62;
const TO = 432;
const LARGE = { medal: [84, 136], number: [78, 116], lantern: [84, 118], nothing: [0, 0] } as const;
/** The letters of a number are not as high as its room. */
const TALL = { medal: 1, number: 0.86, lantern: 1, nothing: 1 } as const;
/** The column of the words: a trail at its side needs some of the room, and so do the lights over the hills. */
const WIDE = { medal: 300, nothing: 300, number: 252, lantern: 252 } as const;
const LOW = 240;

const small = { font: "label", size: 17, line: 23, color: c.sand } as const;
const HEADING = { font: "heading", size: 29, line: 39, color: c.cream } as const;
const UNDER_NUMBER = { font: "label", size: 21, line: 28, color: c.cream } as const;

/** Everything under what the evening came to, from the first line to the last. */
function column({ middle, heading, lit, title, where, souvenir }: Told): readonly Block[] {
  const width = WIDE[middle];
  const head = middle === "number" ? UNDER_NUMBER : HEADING;
  return [
    lines(heading, 2, width, head, 2),
    ...(lit === null
      ? []
      : [lines(lit, 0, width, { ...small, size: 19, line: 26, color: c.gleam })]),
    named(title, width),
    lines(where, 0, width, small, 2),
    ...(souvenir === null ? [] : kept(souvenir)),
  ];
}

/** What the player takes home, over the words of whoever gave it. */
const kept = ({ look, high, presentedBy }: PictureSouvenir): readonly Block[] => [
  { over: 10, high, draw: (y) => look.map((part) => moved(part, UNITS.width / 2, y + high / 2)) },
  ...(presentedBy === null
    ? []
    : [lines(presentedBy, 5, LOW, { ...small, font: "body", line: 22 }, 3)]),
];

/** A part that was drawn around the middle of nothing, at its place. */
function moved(part: Drawn, x: number, y: number): Drawn {
  const box = { x: part.x + x, y: part.y + y };
  if (part.kind !== "art" || part.within === undefined) return { ...part, ...box };
  const { within } = part;
  return { ...part, ...box, within: { ...within, x: within.x + x, y: within.y + y } };
}

/** The night over the hills, as the sky of the story. */
const nightOver = (side: number): Room => ({
  x: side,
  wide: UNITS.width - 2 * side,
  top: 16,
  foot: HILLS,
  point: 1,
});

const spark = ({ x, y, size }: Hung): DrawnPlate => ({
  kind: "plate",
  x: x - size / 2,
  y: y - size / 2,
  width: size,
  height: size,
  color: `${c.gleam}55`,
  edge: `${c.gleam}55`,
  radius: size / 2,
});

const many = (spots: readonly Hung[]): readonly Drawn[] =>
  spots.flatMap((spot) => lantern(spot, Math.max(0.38, 0.8 - 0.05 * spots.length)));

/** The largest lantern of a trail: at the side there are painted ones. */
const NEAREST = 34;

/** The player's own lanterns: up at the side of the words, to the place or to the last of them, which hangs large. */
function ownTrail({ number, lanterns }: Told, spot: Hung, rtl: boolean): readonly Drawn[] {
  const count = number === null ? lanterns - 1 : lanterns;
  if (lanterns === 0) return [];
  const { sparks, lanterns: hung } = trailTo(nightOver(4), spot, { count, beside: 82, rtl }, ASIDE);
  return [
    ...sparks.map(spark),
    ...many(hung.map((one) => ({ ...one, size: Math.min(NEAREST, one.size) }))),
  ];
}

/** What the evening came to, in its light and among its lanterns: the arch belongs to a medal. */
function sky(told: Told, spot: Hung, rtl: boolean): readonly Drawn[] {
  const { middle, art: name, number } = told;
  if (middle === "nothing") return [];
  const halo = { ...art("light-lantern", { ...spot, size: spot.size * 3.4 }), opacity: 0.62 };
  if (name !== null) return [halo, ...many(archIn(nightOver(12), spot)), art(name, spot)];
  const goal = number === null ? lantern(spot, 0.8) : [placeAt(number, spot)];
  return [halo, ...ownTrail(told, spot, rtl), ...goal];
}

/**
 * The picture a player posts: 1080 by 1920 pixels, one keepsake of the evening. What it came to hangs large in the sky, and
 * under it stand the event, its day and one thing the player took home, all of it over the hills. No name of any person is
 * on it, no score, no code and no link (ADR-339). What matters keeps clear of the first and the last tenth, where apps put
 * their own buttons, and no word is smaller than 17 units: that is 12 points in the preview of a phone of 360 by 640.
 */
export function postedPicture(told: Told, rtl: boolean): readonly Drawn[] {
  const blocks = column(told);
  const [least, most] = LARGE[told.middle];
  const tall = TALL[told.middle];
  const used = blocks.reduce((sum, { over, high }) => sum + over + high, 0);
  const free = TO - FROM - used;
  const size = Math.max(least, Math.min(most, free / tall));
  const rest = free - size * tall;
  // What is left over lies above and below it all, so nothing drifts apart. With very long names it begins higher.
  let y = FROM + (rest > 0 ? rest / 2 : rest);
  const spot = { x: UNITS.width / 2, y: y + (size * tall) / 2, size };
  y += size * tall;
  const said = blocks.flatMap(({ over, high, draw }) => {
    const at = y + over;
    y = at + high;
    return draw(at);
  });
  return [
    { kind: "art", art: "finish-night", x: 0, y: 0, ...UNITS, stretch: true },
    ...sky(told, spot, rtl),
    ...said,
    art("mark", { x: UNITS.width / 2, y: 596, size: 26 }),
    words("Questify", { y: 610, width: 300, height: 23 }, { ...small, font: "heading" }),
  ];
}
