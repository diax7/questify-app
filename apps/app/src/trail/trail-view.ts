import { EXPEDITION } from "@questify/shared";
import type { TrailItem } from "#src/trail/trail-items.ts";
import { SPANS } from "#src/trail/trail-moment.ts";
import { buttonOf, centreOf, type EndRow, type StopRow } from "#src/trail/trail-path.ts";

/**
 * Which part of the road a player sees: everything the road does by itself follows from here. `y` is how far it has been
 * scrolled, `view` how high the part of the screen is that shows it.
 */

/** The Scan button rises 17 from the bar over the road, and 12 more stay free so nobody presses it for "Start". */
export const CLEAR = 29;

/** The least the road has to be scrolled so the button of a row stands clear of Scan. */
const clearOf = (row: StopRow | EndRow, view: number): number =>
  row.top + buttonOf(row) + CLEAR - view;

/** On which side of the screen the next stop is, when it is not on it. */
export type Away = "up" | "down" | null;
export type Spot = Readonly<{ top: number; height: number }>;

/** A stop counts as on the screen as long as its middle is. */
export function awayOf(next: Spot | null, y: number, view: number): Away {
  if (next === null) return null;
  const middle = next.top + next.height / 2;
  if (middle < y) return "up";
  return middle > y + view ? "down" : null;
}

/** How long the road is. */
export const endOf = (items: readonly TrailItem[]): number => {
  const last = items.at(-1);
  return last === undefined ? 0 : last.row.top + last.row.height;
};

/** Where each row begins; the first one with the air above it. */
const topsOf = (items: readonly TrailItem[]): readonly number[] =>
  items.map(({ row }, at) => (at === 0 ? 0 : row.top));

/** A place on the road, never before its start or past its end. */
const within = (items: readonly TrailItem[], view: number, y: number): number =>
  Math.max(0, Math.min(y, endOf(items) - view));

/** What the player looks for: the next stop, or the gate once that stands open. */
function goalOf(items: readonly TrailItem[], open: boolean): StopRow | EndRow | undefined {
  const goal = items.find(({ row }) =>
    row.kind === "stop" ? row.next : open && row.kind === "end",
  );
  return goal === undefined || goal.kind === "stage" ? undefined : goal.row;
}

/** The sand over the goal where nothing else has room above it: less than there is under a sign. */
const SAND = 10;

/**
 * Where the view belongs: the player's goal as near the middle as it can be with a whole row at the top of the screen, and in
 * any case with its button clear of Scan. On a low screen that row is the goal itself.
 */
export function placeOf(items: readonly TrailItem[], open: boolean, view: number): number | null {
  const goal = goalOf(items, open);
  if (goal === undefined) return null;
  const clear = clearOf(goal, view);
  const off = (y: number) => Math.abs(y - goal.top - (goal.height - view) / 2);
  const place = topsOf(items)
    .filter((top) => top >= clear && top < goal.top)
    .reduce((best, top) => (off(top) <= off(best) ? top : best), Math.max(clear, goal.top - SAND));
  return within(items, view, place);
}

/** Where the road opens: at its place, or with the first stop still to come when none can be played; and the row there. */
export function openingOf(
  items: readonly TrailItem[],
  open: boolean,
  view: number,
): Readonly<{ row: number; y: number }> {
  const first = items.findIndex((item) => item.kind === "stop" && item.view.look !== "done");
  const y =
    placeOf(items, open, view) ?? within(items, view, topsOf(items)[Math.max(0, first - 1)] ?? 0);
  return { row: items.findIndex(({ row }) => row.top + row.height > y), y };
}

/** The road, and how high the part of the screen is that shows it. */
export type Seen = Readonly<{ items: readonly TrailItem[]; view: number }>;

/** Whether the same rows are there, of whatever size: none has come in, and none was put away under its sign. */
const sameRows = (before: readonly TrailItem[], now: readonly TrailItem[]): boolean =>
  before.length === now.length && before.every(({ id }, at) => id === now[at]?.id);

/** The row with the button a player is about to press, if that is in sight. */
const pressedIn = ({ items, view }: Seen, y: number): TrailItem | undefined =>
  items.find(({ row }) => {
    if (row.kind === "stage" || (row.kind === "stop" && !row.next)) return false;
    const button = row.top + buttonOf(row);
    return button > y && button <= y + view;
  });

/**
 * How far the road has to go so that nothing moves under a player's eyes when its rows, or the screen's part for it, have
 * changed their size. A sponsor's name that comes late, or a line about the connection over the road, must not push "Start"
 * under Scan: the button keeps its place over the lower edge. When it is not in sight, or a player has opened a stage, the
 * row at the top of the screen keeps its own.
 */
export function shiftOf(before: Seen, now: Seen, y: number): number {
  const pressed = sameRows(before.items, now.items) ? pressedIn(before, y) : undefined;
  const held = pressed ?? before.items.find(({ row }) => row.top + row.height > y);
  const same = now.items.find(({ id }) => id === held?.id);
  const lineOf = ({ row }: TrailItem): number =>
    row.top + (pressed === undefined || row.kind === "stage" ? 0 : buttonOf(row));
  const grown = held === undefined || same === undefined ? 0 : lineOf(same) - lineOf(held);
  const by = grown + before.view - now.view;
  return by === 0 ? 0 : within(now.items, now.view, y + by) - y;
}

/** The least a stop that is about to catch light stands down the screen, as a part of it. */
const SIGHT = 0.25;
const discOf = ({ row }: TrailItem): number =>
  row.top + (row.kind === "stage" ? row.height / 2 : centreOf(row));

/** A player who comes back to the road after finishing a quest. */
export type Return = Readonly<{
  /** The stop that will catch light. */
  id: string;
  /** The road as it was, and as it is now. */
  before: readonly TrailItem[];
  items: readonly TrailItem[];
  open: boolean;
  view: number;
  y: number;
  /** They have the road before their eyes, not a page over it. */
  watched: boolean;
  /** They have moved it since they came back to it. */
  touched: boolean;
  /** Without motion the view stands where it belongs at once. */
  still: boolean;
}>;

/** How far down the screen the stop was, where the player left the road; null when it was not there. */
function seenAt({ id, before, view, y }: Return): number | null {
  const was = before.find((item) => item.id === id);
  if (was === undefined) return null;
  const here = discOf(was) - y;
  return here > 0 && here < view ? here : null;
}

/** Where the light runs to from a stop: the next one, or the open gate. Undefined when the next one is somewhere else. */
function aheadOf(
  items: readonly TrailItem[],
  id: string,
  open: boolean,
): StopRow | EndRow | undefined {
  const from = items.findIndex((item) => item.id === id);
  const ahead = items.slice(from + 1).find((item) => item.kind !== "stage")?.row;
  if (ahead?.kind === "stop") return ahead.next ? ahead : undefined;
  return ahead?.kind === "end" && open ? ahead : undefined;
}

/**
 * How far down the screen a stop catches light: where it is for a player who looks at it, though the rows around it have
 * changed their size. Behind a page it stays where it was too, but high enough for the button of the next one to be in sight.
 */
function sightOf(back: Return, stop: TrailItem, seen: number | null): number {
  const { id, items, open, view, watched } = back;
  if (watched && seen !== null) return seen;
  const least = view * SIGHT;
  const ahead = aheadOf(items, id, open);
  const lowest = ahead === undefined ? view : discOf(stop) - clearOf(ahead, view);
  return Math.max(least, Math.min(seen ?? least, lowest));
}

/** Where the moment begins; null when the road stays as the player left it. */
export function startOf(back: Return): number | null {
  const { id, items, open, view, watched, touched, still } = back;
  const seen = seenAt(back);
  const looks = watched && seen !== null;
  if (watched && touched && !looks) return null;
  if (still) return looks ? null : placeOf(items, open, view);
  const stop = items.find((item) => item.id === id);
  if (stop === undefined) return null;
  return within(items, view, discOf(stop) - sightOf(back, stop, seen));
}

/**
 * When the view goes on from the stop that has just been finished: with the light, and it rests before the light arrives; or
 * once its lamp burns when the light leads elsewhere.
 */
export function leaveOf(
  items: readonly TrailItem[],
  id: string,
  open: boolean,
): Readonly<{ delay: number; duration: number }> {
  const [start, end] = SPANS.lamp;
  return aheadOf(items, id, open) === undefined
    ? { delay: end, duration: EXPEDITION.motion.fly }
    : { delay: start, duration: end - start };
}
