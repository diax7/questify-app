import { questTypeShown } from "@questify/shared";
import { findsText } from "#src/lib/find-text.ts";
import { isRecord } from "#src/lib/is-record.ts";
import type { CategoryView, QuestView } from "#src/lib/quests.ts";
import type { IconName } from "#src/ui/Icon.tsx";
import {
  readQuestList,
  roomQuests,
  type QuestList,
  type RoomQuest,
  type RoomStage,
} from "#src/lib/room.ts";

/**
 * The event's quests as one trail: every stage, then its quests, in the order players walk it. The page draws it as one
 * list, so a quest can be carried from any place to any other.
 */

/** The answer of `GET …/quests`, with whether a quest can ask for a photo here; undefined for anything else. */
export function readTrail(body: unknown): (QuestList & Readonly<{ photos: boolean }>) | undefined {
  const list = readQuestList(body);
  return list && { ...list, photos: isRecord(body) && body["photos"] === true };
}

/** What a quest still lacks before players should meet it, the gravest first. */
export type Lack = "off" | "description" | "arabic" | "english";

const isBlank = (text: string | null | undefined): boolean => (text ?? "").trim() === "";

/** The kinds that are only a title without words that say what to do. */
const NEEDS_WORDS: ReadonlySet<string> = new Set(["challenge", "submission"]);

/** Text that is there in the other language only. */
const lacksIn = (language: "ar" | "en", { title, description }: QuestView): boolean => {
  const other = language === "ar" ? "en" : "ar";
  return [title, description].some((text) => isBlank(text[language]) && !isBlank(text[other]));
};

export function lacksOf(
  quest: QuestView,
  featureOn: (feature: string) => boolean,
): readonly Lack[] {
  const { type, description } = quest;
  const wordless = isBlank(description.ar) && isBlank(description.en);
  const lacks: Readonly<Record<Lack, boolean>> = {
    off: !questTypeShown(type, featureOn),
    description: wordless && NEEDS_WORDS.has(type),
    arabic: lacksIn("ar", quest),
    english: lacksIn("en", quest),
  };
  return (Object.keys(lacks) as Lack[]).filter((lack) => lacks[lack]);
}

/** Whether a quest's own hours let players do it now: not yet, yes, or no more. */
export type Hours = "before" | "open" | "after";

export const hoursOf = (
  { opensAt, closesAt }: Pick<QuestView, "opensAt" | "closesAt">,
  now: number,
): Hours => {
  if (closesAt !== null && Date.parse(closesAt) <= now) {
    return "after";
  }
  return opensAt !== null && Date.parse(opensAt) > now ? "before" : "open";
};

/** A quest of the trail: where it stands now, what its hours say, and what it lacks. */
export type TrailQuest = RoomQuest & Readonly<{ hours: Hours; lacks: readonly Lack[] }>;

/**
 * Every quest of the trail at `now`. Pinning one, launching a flash quest and sending a live poll are offered before the
 * event too: in a rehearsal the team tries every feature (FR-1721). Once the event is over nothing is, and no quest has
 * hours of its own any more.
 */
export function trailQuests(
  list: QuestList,
  { stage, featureOn }: Readonly<{ stage: RoomStage; featureOn: (feature: string) => boolean }>,
  now: number,
): readonly TrailQuest[] {
  const over = stage === "over";
  return roomQuests(list, { open: !over, flashOn: featureOn("flashQuests") }, now).map((one) => ({
    ...one,
    lacks: lacksOf(one.quest, featureOn),
    hours: over ? "open" : hoursOf(one.quest, now),
  }));
}

/**
 * How a quest stands on the trail: players do not see it, the team stopped it, it is not finished, its hours are still to
 * come or over, or players can do it now.
 */
export type Standing = "hidden" | "paused" | "lacks" | Hours;

export function standingOf({ quest, hidden, lacks, hours }: TrailQuest): Standing {
  if (hidden) {
    return "hidden";
  }
  if (quest.paused === true) {
    return "paused";
  }
  return lacks.length > 0 ? "lacks" : hours;
}

/**
 * The sign on a quest's picture, for what is out of the ordinary only. A check mark and a clock are none of them: they
 * say that something was counted and how long it takes, everywhere in Questify (`LANTERN_TRAIL.md`). One that is over
 * has its picture dimmed, and says so in its line.
 */
export const SIGNS: Readonly<Partial<Record<Standing, IconName>>> = {
  hidden: "eyeOff",
  paused: "pause",
  lacks: "edit",
  before: "hourglass",
};

/** What the filters over the trail show. */
export const TRAIL_SHOWS = ["all", "lacks", "hidden", "flash", "poll"] as const;
export type TrailShow = (typeof TRAIL_SHOWS)[number];

const SHOWS: Readonly<Record<TrailShow, (one: TrailQuest) => boolean>> = {
  all: () => true,
  lacks: ({ lacks }) => lacks.length > 0,
  hidden: ({ hidden }) => hidden,
  flash: ({ flash }) => flash !== null,
  poll: ({ poll }) => poll !== null,
};

/** Whether the chosen filter shows a quest; a filter this page does not know shows all of them. */
export const trailShows = (show: string, one: TrailQuest): boolean =>
  (SHOWS[show as TrailShow] ?? SHOWS.all)(one);

/** The quests whose title, or the name of whose stage, holds what somebody looks for. */
export const foundOn = (
  query: string,
  quests: readonly TrailQuest[],
  categories: readonly CategoryView[],
): readonly TrailQuest[] => {
  const named = new Map(categories.map(({ id, name }) => [id, name]));
  return quests.filter(({ quest: { title, categoryId } }) => {
    const stage = named.get(categoryId);
    return findsText(query, [title.ar, title.en]) || findsText(query, [stage?.ar, stage?.en]);
  });
};

const STAGE = "stage:";
export const stageKey = (categoryId: string): string => `${STAGE}${categoryId}`;
const stageOf = (key: string): string | undefined =>
  key.startsWith(STAGE) ? key.slice(STAGE.length) : undefined;

/** Every stage and quest by its key, in one line. */
export const trailKeys = (categories: readonly CategoryView[]): readonly string[] =>
  categories.flatMap(({ id, quests }) => [stageKey(id), ...quests.map((quest) => quest.id)]);

/** The line with one quest at another place; nothing stands above the first stage. */
export function carried(
  keys: readonly string[],
  questId: string,
  place: number,
): readonly string[] {
  const rest = keys.filter((key) => key !== questId);
  const at = Math.min(Math.max(place, 1), rest.length);
  return [...rest.slice(0, at), questId, ...rest.slice(at)];
}

/** The quests of each stage as the line has them, by the stage's id. */
export function questsByStage(keys: readonly string[]): ReadonlyMap<string, readonly string[]> {
  const stages = new Map<string, string[]>();
  let last: string[] = [];
  for (const key of keys) {
    const stage = stageOf(key);
    if (stage === undefined) {
      last.push(key);
    } else {
      last = [];
      stages.set(stage, last);
    }
  }
  return stages;
}

/** Where a quest stands in the line: its stage, and its place among that stage's quests, from 1. */
export type Stand = Readonly<{ categoryId: string; place: number; of: readonly string[] }>;

export function standOf(keys: readonly string[], questId: string): Stand | undefined {
  for (const [categoryId, of] of questsByStage(keys)) {
    const at = of.indexOf(questId);
    if (at !== -1) {
      return { categoryId, place: at + 1, of };
    }
  }
  return undefined;
}

type Call = Readonly<{ method: "PATCH" | "PUT"; path: string; payload: object }>;

/**
 * The calls that make a new order the event's own: into the other stage first, whose last place the server gives it, then
 * the stage's order when that is not where it goes. Nothing for a quest that stands where it stood.
 */
export function moveCalls(
  before: readonly string[],
  after: readonly string[],
  questId: string,
): readonly Call[] {
  const from = standOf(before, questId);
  const to = standOf(after, questId);
  if (from === undefined || to === undefined) {
    return [];
  }
  const crossed = from.categoryId !== to.categoryId;
  if (!crossed && from.place === to.place) {
    return [];
  }
  const order: Call = {
    method: "PUT",
    path: `/categories/${to.categoryId}/quests/order`,
    payload: { ids: to.of },
  };
  const into: Call = {
    method: "PATCH",
    path: `/quests/${questId}`,
    payload: { categoryId: to.categoryId },
  };
  const last = to.place === to.of.length;
  return crossed ? (last ? [into] : [into, order]) : [order];
}

/** Which way a quest can go by one step: up past its stage's name into the one before, down into the next. */
export const stepsOf = (
  keys: readonly string[],
  questId: string,
): Readonly<{ up: boolean; down: boolean; at: number }> => {
  const at = keys.indexOf(questId);
  return { at, up: at > 1, down: at !== -1 && at < keys.length - 1 };
};
