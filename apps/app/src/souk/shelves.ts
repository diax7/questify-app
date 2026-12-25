import type { CardLayout } from "@questify/shared";
import { reservationOf } from "#src/event/market.ts";
import {
  rewardAction,
  sectionsOf,
  type RewardAction,
  type ShopReward,
  type ShopView,
} from "#src/event/shop-api.ts";

/** A prize as it stands on the shelf for this player. */
export type Prize = Readonly<{
  reward: ShopReward;
  /** What can be done with it now, or what stands in the way. */
  action: RewardAction;
  /** One of it waits for this player at the desk. */
  mine: boolean;
  /** Points still to earn for it, 0 once the balance covers the price. */
  missing: number;
  /** None are left, for anybody. */
  gone: boolean;
  /** It can be had now: the one thing on the lane that shines. */
  glows: boolean;
}>;

export type Shelf = Readonly<{ section: string | null; prizes: readonly Prize[] }>;

export function prizeOf(reward: ShopReward, view: ShopView, now: number): Prize {
  const action = rewardAction(reward, view, now);
  const missing = Math.max(0, reward.price - view.balance);
  const gone = reward.stockLeft <= 0;
  return {
    reward,
    action,
    mine: reservationOf(reward, view) !== undefined,
    missing,
    gone,
    glows: action === "redeem" || (action === "at_desk" && missing === 0 && !gone),
  };
}

/** What only the balance, or the way to the desk, keeps the player from. */
const REACHABLE: ReadonlySet<RewardAction> = new Set(["too_dear", "at_desk"]);

/** What helps a player on with a prize. */
export type Way = "pass" | "reserve" | "desk" | "save";

/** The one button under a prize: to its ticket, to have it now, to the desk that sells it, or to save for it; or none. */
export function wayTo({ action, mine, missing, gone }: Prize, ended: boolean): Way | null {
  if (mine) return "pass";
  if (action === "redeem") return "reserve";
  if (gone || !REACHABLE.has(action)) return null;
  if (missing === 0) return "desk";
  // After the event nothing more can be earned.
  return ended ? null : "save";
}

/** What keeps a player from a prize for good: no saving helps. */
const OVER: ReadonlySet<RewardAction> = new Set(["ended", "limit", "desk_finished"]);

/**
 * Whether the flag of a goal stands on a prize: always on the goal itself, which nothing else takes back, and on any other
 * that is worth saving for, unless the button under it already says the same. What lies on the player's ticket is not one
 * of them: the lane shows it there, and never as the goal.
 */
export function hasFlag(
  prize: Prize,
  { pinned, ended }: Readonly<Record<"pinned" | "ended", boolean>>,
) {
  if (pinned) return true;
  if (ended || prize.mine || prize.gone || OVER.has(prize.action)) return false;
  return wayTo(prize, ended) !== "save";
}

/** What shines stands first, then what can still be reached, then what is shut, and what is gone last. */
function placeOf({ glows, mine, gone, action }: Prize): number {
  if (glows) return 0;
  if (mine) return 1;
  if (gone) return 3;
  return REACHABLE.has(action) ? 1 : 2;
}

/** `sort` keeps the organizer's order among equals. */
const inOrder = (prizes: readonly Prize[]): readonly Prize[] =>
  [...prizes].sort((a, b) => placeOf(a) - placeOf(b));

/** The shop as shelves, one for each section in the shop's order; what has no section stands on the last. */
export function shelvesOf(view: ShopView, now: number): readonly Shelf[] {
  const prizes = view.rewards.map((reward) => prizeOf(reward, view, now));
  return [...sectionsOf(view.rewards), null]
    .map((section) => ({
      section,
      prizes: inOrder(prizes.filter(({ reward }) => reward.section === section)),
    }))
    .filter((shelf) => shelf.prizes.length > 0);
}

/** Below this many prizes each gets a board of its own, so none stands half empty. */
const PAIRS_FROM = 4;
/** The room a board needs for three prizes beside each other. */
const THREE_FROM = 640;
/** The air between two prizes on a board. */
export const BETWEEN = 14;
/** How wide a letter of a prize's name is, on average. */
const LETTER = 7.6;

/** How many prizes of a shelf stand on one board: as many as leave room for the longest name in two lines. */
export function acrossOf({
  names,
  room,
  words,
  look,
}: Readonly<{
  names: readonly string[];
  /** The width of a board. */
  room: number;
  /** How much larger than usual the person has made the words. */
  words: number;
  /** "list" gives every prize a board of its own. */
  look: CardLayout;
}>): number {
  if (look === "list" || names.length < PAIRS_FROM) return 1;
  const longest = Math.max(...names.map((name) => name.length)) * LETTER * words;
  const fits = (across: number) => ((room - BETWEEN * (across - 1)) / across) * 2 >= longest;
  return (room >= THREE_FROM ? [3, 2] : [2]).find(fits) ?? 1;
}

/** The prizes of a shelf on their boards. A single one left over takes a neighbour with it when three stand together. */
export function boardsOf<T>(prizes: readonly T[], across: number): readonly (readonly T[])[] {
  const boards = Array.from({ length: Math.ceil(prizes.length / across) }, (_, board) =>
    prizes.slice(board * across, (board + 1) * across),
  );
  const [before = [], last = []] = boards.slice(-2);
  if (across < 3 || last.length !== 1) return boards;
  return [...boards.slice(0, -2), before.slice(0, -1), [...before.slice(-1), ...last]];
}
