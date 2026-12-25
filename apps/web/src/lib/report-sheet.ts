import {
  REPORT_LIMITS,
  toLocalInput,
  type ActivityAnalytics,
  type Economy,
  type Participation,
  type QuestsAnalytics,
  type Report,
  type SouvenirList,
  type TeamSponsor,
} from "@questify/shared";
import { questsOf, withQuietOnes, type Activity } from "#src/lib/activity.ts";
import { popularity } from "#src/lib/analytics.ts";
import { questArt } from "#src/lib/art-meaning.ts";
import type { WebArtName } from "#src/lib/art-names.ts";
import { collectedInAll, collectedOf } from "#src/lib/collected.ts";
import type { PrizeSettings, Results } from "#src/lib/prizes.ts";
import type { Bilingual } from "#src/lib/quests.ts";
import { courseOf, type Course } from "#src/lib/report-curve.ts";
import { broughtBy, finishedOf, type Brought, type Finished } from "#src/lib/report-sponsors.ts";
import { prizesOut } from "#src/lib/result-steps.ts";
import { takenOf, type Shelf } from "#src/lib/reward-shelf.ts";
import type { RewardView } from "#src/lib/rewards.ts";
import type { QuestList } from "#src/lib/room.ts";
import { drawnOf, toldAlone, toldOf, type Told } from "#src/lib/told.ts";

/**
 * What stands on the paper an organizer gives away (FR-1208): how the event went, what people did most and what they took
 * home. Never a player, and never a number that points at one: a count of one to four is only told to be that small.
 */

/** Everything the paper is made of, as the API answers it. */
export type Sources = Readonly<{
  report: Report;
  activity: ActivityAnalytics;
  participation: Participation;
  quests: QuestsAnalytics;
  /** How many quests were finished in all, each player's first time, as Overview's wrap-up says it (ADR-905). */
  done: number;
  economy: Economy;
  list: QuestList;
  shelf: Shelf;
  sponsors: readonly TeamSponsor[];
  souvenirs: SouvenirList;
  prizes: PrizeSettings;
  results: Results;
  /** Things given for quests that are in somebody's hands. */
  items: number;
}>;

/** What the counts of the rewards are made of: beside the number of all prizes none of them may give a small one away. */
type Collected = Pick<Sources, "economy" | "results" | "items">;

/** One quest of the short list, with the picture of its type. */
export type QuestPraise = Readonly<{
  id: string;
  name: Bilingual;
  count: Told;
  art: WebArtName;
}>;

/** One reward of the short list, as players saw it; one that has left the shop is drawn by its name. */
export type PrizeGiven = Readonly<{
  id: string;
  reward: Pick<RewardView, "name" | "kind" | "section" | "image">;
  count: Told;
}>;

/** The quests most people finished. */
export function mostDone(
  finished: Finished,
  { categories }: QuestList,
  room: number = REPORT_LIMITS.quests,
): readonly QuestPraise[] {
  const types = new Map(
    categories.flatMap((category) => category.quests.map(({ id, type }) => [id, type] as const)),
  );
  const counts = finishedOf(finished);
  return popularity(finished.quests)
    .all.filter((quest) => quest.done > 0)
    .slice(0, room)
    .map(({ id, title }) => ({
      id,
      name: title,
      count: counts.get(id)?.told ?? "fewer",
      art: questArt(types.get(id) ?? ""),
    }));
}

/** The rewards most people took home. */
export function given(
  sources: Collected & Pick<Sources, "shelf">,
  room: number = REPORT_LIMITS.rewards,
): readonly PrizeGiven[] {
  const collected = collectedOf(sources);
  const inShop = new Map(sources.shelf.rewards.map((reward) => [reward.id, reward]));
  return sources.economy.rewards
    .map(({ id, name }) => ({ id, name, ...(collected.get(id) ?? { count: 0, told: 0 }) }))
    .filter(({ count }) => count > 0)
    .toSorted((one, other) => other.count - one.count)
    .slice(0, room)
    .map(({ id, name, told }) => ({
      id,
      count: told,
      reward: inShop.get(id) ?? { name, kind: "item", section: null, image: null },
    }));
}

/** How many sponsors have a mark of their own on the paper; the others follow by name. */
const MARKS = 10;

export type Thanks = Readonly<{
  marks: readonly Readonly<{ sponsor: TeamSponsor; brought: Brought | null }>[];
  names: readonly TeamSponsor[];
}>;

/** Everybody who is thanked, in the order of the event's own list, the first ones with what they brought. */
export function thanksTo(
  sources: Collected & Pick<Sources, "sponsors" | "quests" | "done" | "souvenirs">,
): Thanks {
  const { sponsors } = sources;
  const brought = broughtBy(sources);
  return {
    marks: sponsors.slice(0, MARKS).map((sponsor) => ({ sponsor, brought: brought(sponsor) })),
    names: sponsors.slice(MARKS),
  };
}

/**
 * Every hour or day up to the moment the paper is from, or to the event's last one when that was earlier: a quiet end is
 * part of the evening, and the silence after it is not.
 */
export function eveningOf(
  activity: ActivityAnalytics,
  { event: { endsAt, zone }, generatedAt }: Pick<Report, "event" | "generatedAt">,
): Activity {
  const now = Date.parse(generatedAt);
  const last = endsAt === null ? now : Math.min(now, Date.parse(endsAt) - 1);
  return withQuietOnes(questsOf(activity), toLocalInput(new Date(last), zone));
}

/** Whether the event still runs at the moment the paper is from: its numbers are not its last ones then. */
export function stillRuns({
  event: { startsAt, endsAt },
  generatedAt,
}: Pick<Report, "event" | "generatedAt">): boolean {
  const now = Date.parse(generatedAt);
  return (
    (startsAt === null || now >= Date.parse(startsAt)) &&
    (endsAt === null || now < Date.parse(endsAt))
  );
}

/** The last moment to collect a prize of the first ranks, while one waits at the desk; null where nobody has to come. */
export function lastToCollect(
  { state, places, claimUntil }: Pick<Results, "state" | "places" | "claimUntil">,
  { generatedAt }: Pick<Report, "generatedAt">,
): string | null {
  const waits = state === "revealed" && prizesOut(places).waiting > 0;
  return waits && claimUntil !== null && Date.parse(claimUntil) > Date.parse(generatedAt)
    ? claimUntil
    : null;
}

/** The people of the event: how many joined, and how many of them finished something. */
export type People = Readonly<{
  joined: Told;
  tookPart: Told;
  /** The second of the first in percent; null with a number that is not told. */
  percent: number | null;
  /** Who finished something on more than one day. */
  cameBack: Told;
}>;

export function peopleOf({
  headline: { joined, active, activation, returning },
}: Pick<Report, "headline">): People {
  const tookPart = toldAlone(active);
  return {
    joined: toldAlone(joined),
    tookPart,
    percent: drawnOf(tookPart) === null ? null : activation,
    cameBack: toldAlone(returning),
  };
}

/** What the first sheet shows. */
export type Paper = Readonly<{
  runs: boolean;
  course: Course | null;
  people: People;
  /** Finished quests in all. */
  done: Told;
  collected: Told;
  mostDone: readonly QuestPraise[];
  prizes: readonly PrizeGiven[];
  rankPrizes: readonly Bilingual[];
  collectBy: string | null;
  thanks: Thanks;
}>;

/** How many quests and rewards are named where no curve and no days stand above them. */
const ROWS_ALONE = 8;

export function paperOf(sources: Sources): Paper {
  const { report, activity, done, list, prizes, results } = sources;
  const evening = eveningOf(activity, report);
  const course = courseOf(evening);
  const room = course === null ? ROWS_ALONE : undefined;
  return {
    runs: stillRuns(report),
    course,
    people: peopleOf(report),
    done: toldAlone(done),
    collected: toldAlone(collectedInAll(sources)),
    mostDone: mostDone(sources, list, room),
    prizes: given(sources, room),
    rankPrizes: prizes.rankPrizes ? prizes.prizes.map(({ name }) => name) : [],
    collectBy: lastToCollect(results, report),
    thanks: thanksTo(sources),
  };
}

/** The rows of a table that fit, and how many more there are. The line that says so takes the place of a row. */
export type Fitted<Row> = Readonly<{ rows: readonly Row[]; more: number }>;

export function fitted<Row>(rows: readonly Row[], room: number): Fitted<Row> {
  return rows.length <= room
    ? { rows, more: 0 }
    : { rows: rows.slice(0, room - 1), more: rows.length - room + 1 };
}

/** The lines that the quests, the rewards and the surveys of the second sheet share. */
export const TABLE_LINES = 30;
/** What the rewards may take of them when there are as many quests as that. */
const PRIZE_LINES = 9;

export type QuestLine = Readonly<{
  id: string;
  name: Bilingual;
  category: Bilingual;
  done: Told;
  /** The share of everybody who joined; null with a number that is not told. */
  percent: number | null;
}>;

export type PrizeLine = Readonly<{
  id: string;
  name: Bilingual;
  collected: Told;
  reserved: Told;
  /** Nothing is left of a reward that has been taken off the shelf. */
  left: number | undefined;
}>;

function prizeLines(sources: Collected): readonly PrizeLine[] {
  const { rewards } = sources.economy;
  const collected = collectedOf(sources);
  const reserved = toldOf(rewards.map((sold) => takenOf(sold).reserved));
  return rewards.map(({ id, name, stockLeft, removed }, index) => ({
    id,
    name,
    collected: collected.get(id)?.told ?? "fewer",
    reserved: reserved[index] ?? "fewer",
    left: removed ? undefined : stockLeft,
  }));
}

/**
 * The tables behind the first sheet, on one sheet whatever the event: the surveys keep their lines, the rewards a few,
 * and the quests have the rest.
 */
export function tablesOf(
  sources: Collected & Pick<Sources, "quests" | "done" | "report">,
  room = TABLE_LINES,
): Readonly<{ quests: Fitted<QuestLine>; prizes: Fitted<PrizeLine> }> {
  const { surveys } = sources.report;
  const taken = surveys.reduce((lines, { questions }) => lines + 1 + questions.length, 0);
  const prizes = prizeLines(sources);
  const rows = popularity(sources.quests).all;
  const counts = finishedOf(sources);
  const all = rows.map(({ id, title, category, percent }): QuestLine => {
    const done = counts.get(id)?.told ?? "fewer";
    return { id, name: title, category, done, percent: drawnOf(done) === null ? null : percent };
  });
  const free = room - taken;
  const forPrizes = Math.min(prizes.length, Math.max(PRIZE_LINES, free - all.length));
  return { quests: fitted(all, free - forPrizes), prizes: fitted(prizes, forPrizes) };
}
