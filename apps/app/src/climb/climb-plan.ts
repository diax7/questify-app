import type { ShownRow } from "#src/event/ranking.ts";

/** The first three stand on plinths before the gate; everybody after them on a step. */
export const ON_TOP = 3;

/** The dark landing between the last of the first ten and a player who stands further down. */
export const LANDING = 14;

/** A step no higher than this, so a tall phone gives its room to the gate. */
const STEP_MOST = 54;
/** A step this high reads well; only above it does the gate of a plain list take room from the steps. */
const STEP_GOOD = 44;
/** The lowest step with the first three above it; with less room they stand on steps like everybody else. */
const STEP_UNDER_TOP = 39;
/** Lower than this the words on a step could not be read: a window that low scrolls. */
const STEP_LEAST = 34;

/** The player's own step is this high where the gate can give it: a long name, and what is missing to the next place. */
const OWN_LEAST = 50;
/** What stays free under the last row, over the phone's own edge: at least this, and more in a higher window. */
export const UNDER_LAST = 8;

/** The room above the steps: at least the first three with small faces, and at most a gate as wide as a phone. */
const TOP_LEAST = 132;
const TOP_MOST = 290;
/** So many have a step at most, with the first three; the steps nobody stands on yet are drawn as well. */
const PLACES = 10;

export type ClimbPlan = Readonly<{
  /** From the top of the room to the front edge of the terrace, where the stairs begin. */
  line: number;
  /** How high a step is, taken over all of them, and how many carry somebody. */
  step: number;
  steps: number;
  /** Whether the first three stand before the gate. */
  onTop: boolean;
  /** The step, counted from the terrace, before which the landing lies; null when all steps join. */
  landingBefore: number | null;
  /** The player's own step, counted in the same way, and how much higher than the others it is; null where they have none. */
  own: Readonly<{ at: number; higher: number }> | null;
}>;

const within = (least: number, value: number, most: number): number =>
  Math.max(least, Math.min(most, value));

const underLast = (room: number): number => within(UNDER_LAST, Math.round(room * 0.016), 12);

/** Whether the player's own row stands further down than the row above it: places the list does not show lie between. */
export const standsApart = (rows: readonly Pick<ShownRow, "rank" | "isMe">[]): boolean => {
  const own = rows.at(-1);
  const above = rows.at(-2);
  return own?.isMe === true && above !== undefined && own.rank > above.rank + 1;
};

/** The higher window of a tablet shows a larger gate, and the largest where the steps leave it that much. */
const topMost = (width: number): number => within(TOP_MOST, width * 0.36, 420);
const topSpare = (width: number): number => within(TOP_MOST, width * 0.6, 520);

type Asked = Readonly<{
  /** The height the climb has, down to where the phone's own edge begins, and the width of the window. */
  room: number;
  width: number;
  /** How many stand on it, the player's own row included. */
  rows: number;
  /** The event shows its first three on the podium (FR-1832). */
  podium: boolean;
  /** The last of the rows stands on its own, behind the landing. */
  apart: boolean;
  /** Which of the rows is the player's own; -1 for none of them. */
  own: number;
}>;

/** Steps as high as this, before it is known where they begin. */
type Laid = Pick<ClimbPlan, "step" | "steps" | "onTop" | "landingBefore">;

/** The player's own step, as much higher than the others as its two lines need and the room above the steps can give. */
function ownStep(laid: Laid, own: number, spare: number): ClimbPlan["own"] {
  const at = own - (laid.onTop ? ON_TOP : 0);
  if (at < 0) return null;
  const higher = OWN_LEAST - seatOf({ ...laid, line: 0, own: null });
  return { at, higher: within(0, higher, Math.max(0, spare)) };
}

/** The first three before the gate and a step for everybody else; null where the steps would get too low for it. */
function withTop({ room, width, rows, apart, own }: Asked): ClimbPlan | null {
  const free = room - underLast(room) - (apart ? LANDING : 0);
  const below = Math.max(0, rows - ON_TOP);
  const wanted = within(TOP_LEAST, room * 0.38, topMost(width));
  const step =
    below === 0
      ? STEP_MOST
      : within(STEP_UNDER_TOP, Math.floor((free - wanted) / below), STEP_MOST);
  const left = free - below * step;
  if (left < TOP_LEAST) return null;
  const laid = { step, steps: below, onTop: true, landingBefore: apart ? below - 1 : null };
  const mine = ownStep(laid, own, left - TOP_LEAST);
  // What the steps of ten leave over makes the gate larger. Fewer players do not: their steps are only free.
  const most = below < PLACES - ON_TOP ? topMost(width) : topSpare(width);
  return { ...laid, own: mine, line: Math.min(left - (mine?.higher ?? 0), most) };
}

/** Everybody on a step, and the gate over them as large as the steps leave room for. */
function allOnSteps({ room, width, rows, apart, own }: Asked): ClimbPlan {
  const free = room - underLast(room) - (apart ? LANDING : 0);
  const slots = Math.max(1, rows);
  const share = (gate: number) => Math.floor((free - gate) / slots);
  const step = within(
    STEP_LEAST,
    Math.max(share(Math.min(TOP_LEAST, room * 0.2)), Math.min(STEP_GOOD, share(0))),
    STEP_MOST,
  );
  const laid = { step, steps: rows, onTop: false, landingBefore: apart ? rows - 1 : null };
  const left = Math.max(0, free - slots * step);
  const mine = ownStep(laid, own, left);
  return { ...laid, own: mine, line: Math.min(left - (mine?.higher ?? 0), topMost(width)) };
}

/** Lays the climb out in the room it has, so that nobody scrolls (FR-603). Few players leave steps free, never a gap. */
export const climbPlan = (asked: Asked): ClimbPlan =>
  (asked.podium && asked.rows > 0 ? withTop(asked) : null) ?? allOnSteps(asked);

/** The gate alone, for a ranking without players: the words that say so stand under it. */
export const gatePlan = (room: number, width: number): ClimbPlan => ({
  line: within(TOP_LEAST, room * 0.5, topMost(width) * 1.2),
  step: STEP_MOST,
  steps: 0,
  onTop: false,
  landingBefore: null,
  own: null,
});

/** However few steps there are, the next one is never higher than this share more. */
const NEARER = 0.03;

/**
 * How much higher each step is than the one above it: the stairs come towards the player, as in the painting. The highest
 * step stays high enough for its words.
 */
function growth({ step, steps }: Pick<ClimbPlan, "step" | "steps">): number {
  if (steps < 2) return step * NEARER;
  const gaps = steps - 1;
  return Math.max(
    0,
    Math.min((step * 0.2) / gaps, ((step - STEP_LEAST) * 2) / gaps, step * NEARER),
  );
}

/** Where the step at `index` begins, from the top of the room. */
export function stepTop(plan: ClimbPlan, index: number): number {
  const { line, step, steps, landingBefore, own } = plan;
  const landing = landingBefore !== null && index >= landingBefore ? LANDING : 0;
  const higher = own !== null && index > own.at ? own.higher : 0;
  // Together they are as high as if they were all the same.
  const all = Math.round(index * step + (growth(plan) * index * (index - steps)) / 2);
  return line + landing + higher + all;
}

const heightOf = (plan: ClimbPlan, index: number): number => {
  const next = stepTop(plan, index + 1) - (index + 1 === plan.landingBefore ? LANDING : 0);
  return next - stepTop(plan, index);
};

/** The room for one player: the same on every step, at its lower edge. What a nearer step has more is its tread. */
export function seatOf(plan: ClimbPlan): number {
  return plan.steps === 0 ? plan.step : heightOf({ ...plan, own: null }, 0);
}

/** The room on this step: more of it on the player's own. */
export const seatOn = (plan: ClimbPlan, index: number): number =>
  seatOf(plan) + (plan.own?.at === index ? plan.own.higher : 0);

/** The front of a step, as a share of the seat; the rest of the step is its tread. */
const FRONT = 0.82;

export type Step = Readonly<{ top: number; height: number; tread: number }>;

export function stepAt(plan: ClimbPlan, index: number): Step {
  const height = heightOf(plan, index);
  const front = Math.round(seatOn(plan, index) * FRONT);
  return { top: stepTop(plan, index), height, tread: height - front };
}

/** Where the step at `index` ends, and whoever stands on it. */
export function footOf(plan: ClimbPlan, index: number): number {
  const { top, height } = stepAt(plan, index);
  return top + height;
}

/** Where the seat of the step at `index` begins. */
export const seatTop = (plan: ClimbPlan, index: number): number =>
  footOf(plan, index) - seatOn(plan, index);

/**
 * The steps down to the lower edge of the screen, with people on them or not. In a high window they end one step after the
 * last place there is, and the ground lies before them.
 */
export function stepsDown(plan: ClimbPlan, height: number): readonly Step[] {
  const most = Math.max(plan.steps, PLACES - (plan.onTop ? ON_TOP : 0)) + 1;
  const steps: Step[] = [];
  while (steps.length < most && stepTop(plan, steps.length) < height)
    steps.push(stepAt(plan, steps.length));
  return steps;
}

/** What stands on the steps keeps together in the middle of a wide window. */
const WORDS_WIDEST = 560;
export const wordsWidth = (width: number): number =>
  Math.min(WORDS_WIDEST, width - 2 * (width < 360 ? 10 : 14));

/** Measured on `climb-night`, as shares of its height: the front edge of the terrace, the tips of the flags, the gate's foot. */
const EDGE = 0.782;
const FLAGS = 0.385;
const GATE_WIDE = 0.552;
/** How wide the open arch in it is. */
export const ARCH = 0.127;

/** `x` and `bottom` say where it begins, from the real left of the page in both languages. */
export type Painting = Readonly<{ x: number; bottom: number; width: number; height: number }>;

/**
 * Where the painted gate lies in a page this wide. Its terrace ends `below` over the page's lower edge, where the stairs
 * begin, and the gate is as high as the room `above` that line, but never wider than the page.
 */
export function paintingFor(width: number, below: number, above: number): Painting {
  const widest = (width * 0.98) / GATE_WIDE;
  const height = Math.round(within(width / 2, above / (EDGE - FLAGS), widest));
  return {
    x: Math.round(width / 2 - height),
    bottom: Math.round(below - height * (1 - EDGE)),
    width: height * 2,
    height,
  };
}

/** What makes the picture at `base` look as if it lay at `place`: how much larger it is, and how far down its middle moves. */
export function shiftTo(base: Painting, place: Painting): Readonly<{ scale: number; y: number }> {
  const middle = ({ bottom, height }: Painting) => bottom + height / 2;
  return { scale: place.height / base.height, y: middle(base) - middle(place) };
}

/** One player's way up since this phone last showed them: from one step to another, and how many places it was. */
export type Rise = Readonly<{ from: number; to: number; places: number }>;

/**
 * The way the player's own row has come since the place this phone last showed; null when it is not higher, or not known.
 * Steps count from the terrace, and somebody who came from far below starts one step under the last. Before the gate
 * nobody walks: there `from` and `to` are the same.
 */
export function riseOf(
  shown: number | undefined,
  rows: readonly Pick<ShownRow, "rank" | "isMe">[],
  onTop: boolean,
): Rise | null {
  const at = rows.findIndex((row) => row.isMe);
  const own = rows[at];
  if (shown === undefined || own === undefined || own.rank >= shown) return null;
  const first = onTop ? ON_TOP : 0;
  const places = shown - own.rank;
  const to = at - first;
  return { from: to < 0 ? to : Math.min(to + places, rows.length - first), to, places };
}
