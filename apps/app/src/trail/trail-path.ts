import { isLit } from "#src/event/lantern.ts";
import type { Category, Quest } from "#src/event/quests-api.ts";

/**
 * Where everything on the trail stands (ADR-844). The road runs from top to bottom in reading order and crosses from
 * side to side. `x` counts from the start of the column in both languages, `y` from the top of its row. A row is all
 * that a list draws at a time, so every stone belongs to exactly one, and nothing but light reaches over its edge.
 */

/** The strip under each stop, in which the road crosses to the next one. */
export const BAND = 40;
/** From stone to stone along the road. */
const STEP = 19;
/** The air above the first row. */
const AIR = 12;
/** The height of each kind of row at the phone's normal text size, without the strip. */
const ZONE = { stage: 104, stop: 96, next: 196, end: 236 } as const;
/** Half a disc, and how far the middle of a stop is from the end of its row's zone when it is the next one. */
const NEXT_FOOT = 58;
/** What stays free under the card of the next stop, and at the end of the road under the button of the open gate. */
const CARD_AIR = 8;
const GATE_AIR = 30;

export type Stage = Readonly<{
  category: Category;
  /** Its quests are put away under its sign (FR-230). */
  folded: boolean;
}>;

/** What the rows are laid out from. */
export type Plan = Readonly<{
  stages: readonly Stage[];
  /** The quest that is the next stop. */
  nextId: string | null;
  /** The phone's text size, 1 to 1.4. */
  words: number;
  /** The room that more lines take on a sign, a stop or at the gate, by the id of the stage or the quest, or `end`. */
  more: (id: string) => number;
  /** Whether the stage of this id has a sign. Only under one can its quests be put away, for it also brings them back. */
  signed: (id: string) => boolean;
  /** How high the part of the screen is that shows the road. */
  view: number;
}>;

/** Which of the four places a stop has: two at the start side, two at the end side. */
export type Turn = 0 | 1 | 2 | 3;

type Place = Readonly<{ top: number; height: number }>;
export type StageRow = Place & Readonly<{ kind: "stage"; stage: Stage }>;
export type StopRow = Place &
  Readonly<{ kind: "stop"; category: Category; quest: Quest; next: boolean; turn: Turn }>;
export type EndRow = Place & Readonly<{ kind: "end" }>;
export type TrailRow = StageRow | StopRow | EndRow;

/** The middle of the first, second, third and fourth stop; then it begins again. */
export function lanes(width: number): Readonly<Record<Turn, number>> {
  const sway = Math.round(Math.min(26, Math.max(0, (width - 300) * 0.35)));
  return { 0: 60, 1: 60 + sway, 2: width - 60, 3: width - 60 - sway };
}

/** From the middle of the next stop to its card, and the air in the card on each side of its words. */
const BESIDE_NEXT = 58;
const CARD_PAD = 12;

/** How wide the words in the card of the next stop are where it has the least room: on the two inner lanes. */
export const cardWords = (width: number): number =>
  width - lanes(width)[1] - BESIDE_NEXT - 2 * CARD_PAD;

/** The stops of one stage, the first of which is the trail's `from`th. */
const stopsOf = ({ category }: Stage, from: number, nextId: string | null) =>
  category.quests.map((quest, index) => ({
    kind: "stop" as const,
    category,
    quest,
    next: quest.id === nextId,
    turn: ((from + index) % 4) as Turn,
  }));

/**
 * The rows of the trail with their places, as a list needs them (`getItemLayout`). A road shorter than the screen lies in its
 * middle.
 */
export function rowsOf({ stages, nextId, words, more, signed, view }: Plan): readonly TrailRow[] {
  const rows: TrailRow[] = [];
  let top = 0;
  let stops = 0;
  const put = <T extends object>(row: T, id: string, zone: number, strip = 0) => {
    const height = Math.round((zone + more(id)) * words) + strip;
    const placed = { ...row, top, height };
    top += height;
    return placed;
  };
  for (const stage of stages) {
    const { id } = stage.category;
    if (signed(id)) {
      rows.push(put({ kind: "stage" as const, stage }, id, ZONE.stage));
      if (stage.folded) continue;
    }
    for (const stop of stopsOf(stage, stops, nextId))
      rows.push(put(stop, stop.quest.id, stop.next ? ZONE.next : ZONE.stop, BAND));
    stops += stage.category.quests.length;
  }
  rows.push(put({ kind: "end" as const }, "end", ZONE.end));
  const from = Math.max(AIR, Math.round((view - top) / 2));
  return rows.map((row) => ({ ...row, top: row.top + from }));
}

/** Where the button of a row ends, seen from the top of the row: that of the next stop's card, or that of the open gate. */
export const buttonOf = (row: StopRow | EndRow): number =>
  row.height - (row.kind === "stop" ? BAND + CARD_AIR : GATE_AIR);

/** The middle of a stop's disc in its row, and the end of the road in the last one. */
export function centreOf(row: StopRow | EndRow): number {
  if (row.kind === "end") return 30;
  return row.next ? row.height - BAND - NEXT_FOOT : (row.height - BAND) / 2;
}

export type Box = Readonly<{ x: number; y: number; width: number; height: number }>;
const around = (x: number, y: number, width: number, height = width): Box => ({
  x: x - width / 2,
  y: y - height / 2,
  width,
  height,
});

/** The size of a seal, of the disc that waits for one, and of the disc of the next stop. */
export const SEAL = 74;
export const DISC = 70;
export const NEXT_DISC = 88;

/** Where the parts of a stop stand in its row. */
export function partsOf(row: StopRow, width: number, words: number) {
  const x = lanes(width)[row.turn];
  const y = centreOf(row);
  const atStart = row.turn < 2;
  const out = atStart ? -1 : 1;
  const gap = row.next ? BESIDE_NEXT : 54;
  const side = { x: atStart ? x + gap : 0, width: (atStart ? width - x : x) - gap };
  const tall = row.height - BAND - 16 * words;
  return {
    atStart,
    /** How high the part of the row is that belongs to the stop itself. */
    zone: row.height - BAND,
    middle: { x, y },
    /** Its lamp hangs in front of the disc's edge. */
    post: around(x + out * 43, y - 6, 44, 84),
    /** The flame in the lamp of the post. */
    lamp: { x: x + out * 32, y: y - 11 },
    disc: around(row.next ? x : x - out * 6, y, row.next ? NEXT_DISC : DISC),
    seal: around(x - out * 6, y, SEAL),
    /** The fennec stands on the disc of the next stop. */
    guide: around(x, y - 82, 100),
    words: { ...side, y: y - tall / 2, height: tall },
    /** The room of the card, which grows upwards from its foot. */
    card: { ...side, y: 4, height: buttonOf(row) - 4 },
  };
}

export type Stone = Readonly<{
  /** The quest whose stop its road leaves. */
  from: string;
  x: number;
  y: number;
  /** Degrees, along the road, for a page that reads from left to right. */
  turn: number;
  /** Its place on the road that leads away from its stop: light walks along it in this order. */
  step: number;
  /** Whether that stop's lantern burns, and the fennec has gone on from there. */
  lit: boolean;
}>;
type Laid = Readonly<{ row: number; x: number; y: number; turn: number }>;

/** Stones straight down from `from` to `to`. */
const down = (row: number, x: number, from: number, to: number): Laid[] =>
  Array.from({ length: Math.max(0, Math.ceil((to - from) / STEP)) }, (_, index) => ({
    row,
    x,
    y: from + index * STEP,
    turn: 90,
  }));

/** Stones along a soft S from `x0` to `x1` through the strip that starts at `top`, all as far from one another. */
function across(row: number, x0: number, x1: number, top: number): Laid[] {
  const height = BAND - 8;
  const point = (t: number) => {
    const u = 1 - t;
    return {
      x: x0 + (x1 - x0) * (3 * u * t * t + t ** 3),
      y: top + height * (2.25 * u * u * t + 0.75 * u * t * t + t ** 3),
    };
  };
  const parts = Array.from({ length: 60 }, (_, part) => {
    const [from, to] = [point(part / 60), point((part + 1) / 60)];
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    return { from, dx, dy, length: Math.hypot(dx, dy) };
  });
  const whole = parts.reduce((sum, part) => sum + part.length, 0);
  const step = whole / Math.max(1, Math.round(whole / STEP));
  const stones: Laid[] = [];
  let walked = 0;
  for (const { from, dx, dy, length } of parts) {
    const share = (step * (stones.length + 0.5) - walked) / length;
    if (share <= 1)
      stones.push({
        row,
        x: from.x + dx * share,
        y: from.y + dy * share,
        turn: (Math.atan2(dy, dx) * 180) / Math.PI,
      });
    walked += length;
  }
  return stones;
}

const NEXT_REACH = 142;
const STOP_REACH = 52;
/** How far down its row the road may run before it meets what stands there. */
function reachOf(row: StopRow | EndRow): number {
  if (row.kind === "end") return centreOf(row);
  return centreOf(row) - (row.next ? NEXT_REACH : STOP_REACH);
}

/** The road from one stop to the next, or to the gate. A sign that stands between hides the part under it. */
function roadFrom(rows: readonly TrailRow[], index: number, width: number): Laid[] {
  const row = rows[index];
  const ahead = rows.findIndex((other, at) => at > index && other.kind !== "stage");
  const to = rows[ahead];
  if (row?.kind !== "stop" || to === undefined || to.kind === "stage") return [];
  const lane = lanes(width);
  const [x0, x1] = [lane[row.turn], to.kind === "end" ? width / 2 : lane[to.turn]];
  const strip = row.height - BAND;
  return [
    ...down(index, x0, centreOf(row) + (row.next ? 58 : 50), strip - 4),
    ...across(index, x0, x1, strip - 2),
    ...(ahead === index + 1 ? down(ahead, x1, 8, reachOf(to)) : []),
  ];
}

/** The room the lantern takes that waits on an empty road. */
const WAITS = 46;

/**
 * The dark road through a whole screen while nobody knows yet what stands on it. It crosses from side to side right in the
 * middle, where one lantern waits, so no stone lies under that.
 */
export function roadAhead(width: number, height: number): readonly Stone[] {
  const tall = ZONE.stop + BAND;
  const [x, y] = [width / 2, height / 2];
  const crossing = ZONE.stop - 2 + (BAND - 8) / 2;
  const above = Math.ceil(y / tall);
  const side = (row: number) => (row % 2 === 0 ? 60 : width - 60);
  return Array.from({ length: 2 * above + 1 }, (_, row) => {
    const top = y - crossing + (row - above) * tall;
    return [
      ...down(row, side(row), 8, ZONE.stop - 4),
      ...across(row, side(row), side(row + 1), ZONE.stop - 2),
    ].map((stone) => ({ ...stone, y: stone.y + top }));
  })
    .flat()
    .filter((stone) => Math.hypot(stone.x - x, stone.y - y) > WAITS)
    .map(({ row, ...stone }, step) => ({ ...stone, from: `${row}`, step, lit: false }));
}

/** The stones of every row. */
export function stonesOf(rows: readonly TrailRow[], width: number): readonly (readonly Stone[])[] {
  const laid = rows.map((): Stone[] => []);
  rows.forEach((row, index) => {
    if (row.kind !== "stop") return;
    const { id } = row.quest;
    const lit = isLit(row.quest) && !row.next;
    roadFrom(rows, index, width).forEach(({ row: at, ...stone }, step) =>
      laid[at]?.push({ ...stone, from: id, step, lit }),
    );
  });
  return laid;
}
