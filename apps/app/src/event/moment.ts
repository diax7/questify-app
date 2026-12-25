import type { HomeKey, PlayerTab } from "@questify/shared";
import type { Pose } from "#src/art/Guide.tsx";
import type { Home } from "#src/event/home-api.ts";
import { isOn } from "#src/event/rehearsal.ts";

type Active = Extract<Home["standing"], { status: "active" }>;
type Situation = Pick<Home, "upNext" | "rankingOn" | "shopWindow"> &
  Readonly<{ event: Pick<Home["event"], "statusNow" | "rehearsal"> }>;

/**
 * Where a player stands in the event, which decides the one thing Home puts forward: the gate is still closed
 * (`before`), a quest waits (`quest`, or `browse` when the organizer hides the suggestion), every quest is done (`all`),
 * nothing is open right now (`between`), or the event ended (`over`). A rehearsal has the moments of the running event.
 */
export type Moment = "before" | "quest" | "browse" | "all" | "between" | "over";

export function momentOf(
  home: Situation,
  standing: Pick<Active, "questsDone" | "questsTotal">,
  shown: Readonly<{ blocks: readonly HomeKey[]; tabs: readonly PlayerTab[] }>,
): Moment {
  if (!isOn(home.event)) return home.event.statusNow === "scheduled" ? "before" : "over";
  if (home.upNext !== null && shown.tabs.includes("quests"))
    return shown.blocks.includes("upNext") ? "quest" : "browse";
  return standing.questsTotal > 0 && standing.questsDone >= standing.questsTotal
    ? "all"
    : "between";
}

/** The places the one button can lead to. */
export type Way =
  | "quest"
  | "quests"
  | "agenda"
  | "info"
  | "rewards"
  | "ranking"
  | "recap"
  | "history";

export type Open = Readonly<{
  agenda: boolean;
  rewards: boolean;
  ranking: boolean;
  recap: boolean;
}>;

type Choice = readonly [way: Way, needs: keyof Open | null];
const SPEND_OR_LOOK: readonly Choice[] = [
  ["rewards", "rewards"],
  ["ranking", "ranking"],
  ["history", null],
];
/** What each moment offers, best first; the last choice of each is always open. */
const CHOICES: Readonly<Record<Moment, readonly Choice[]>> = {
  quest: [["quest", null]],
  browse: [["quests", null]],
  before: [
    ["agenda", "agenda"],
    ["info", null],
  ],
  all: SPEND_OR_LOOK,
  between: SPEND_OR_LOOK,
  over: [
    ["recap", "recap"],
    ["history", null],
  ],
};

/** The first place that is open and makes sense now; there is always one, so Home never ends in a dead end. */
export function wayFrom(moment: Moment, open: Open): Way {
  const choice = CHOICES[moment].find(([, needs]) => needs === null || open[needs]);
  return choice === undefined ? "history" : choice[0];
}

const POSES: Readonly<Record<Moment, Pose>> = {
  before: "wait",
  quest: "lantern",
  browse: "lantern",
  all: "cheer",
  between: "coffee",
  over: "leave",
};

/** What the fennec does at this moment; it greets a player who has not started yet. */
export const poseFor = (moment: Moment, done: number): Pose =>
  done === 0 && (moment === "quest" || moment === "browse") ? "wave" : POSES[moment];
