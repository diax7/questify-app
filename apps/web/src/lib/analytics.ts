import {
  withArabicComma,
  type Language,
  type Participation,
  type QuestsAnalytics,
} from "@questify/shared";
import type { Bilingual } from "#src/lib/quests.ts";

/** How many rows a panel lists before "View more" opens the rest (every list panel keeps one size). */
export const PANEL_ROWS = 5;

/** A whole percent of `part` in `whole`, never over 100; null when there is no whole to take it of. */
export function percentOf(part: number, whole: number): number | null {
  return whole <= 0 ? null : Math.min(100, Math.max(0, Math.round((part * 100) / whole)));
}

export type SourceKey = "code" | "qr" | "link" | "publicList" | "invite" | "other";

/**
 * The six rows of "Joined by" (FR-1202): the five join sources, then everything else (added by staff, rehearsal accounts,
 * enrollments older than the join source) in one row, so the rows always add up to the players joined.
 */
export function sourceRows(
  sources: Participation["sources"],
): readonly Readonly<{ key: SourceKey; count: number }>[] {
  return [
    { key: "code", count: sources.code },
    { key: "qr", count: sources.qr },
    { key: "link", count: sources.link },
    { key: "publicList", count: sources.public_list },
    { key: "invite", count: sources.invite },
    { key: "other", count: sources.operator + sources.rehearsal + sources.other },
  ];
}

/** The ways people really came in, the one that brought most first. */
export const cameBy = (sources: Participation["sources"]): ReturnType<typeof sourceRows> =>
  sourceRows(sources)
    .filter(({ count }) => count > 0)
    .toSorted((first, second) => second.count - first.count);

type Category = QuestsAnalytics["categories"][number];

/** One step of a route (FR-1204). */
export type RouteStep = Readonly<{
  id: string;
  title: Bilingual;
  /** Players who completed it. */
  done: number;
  /** Their share of those who completed the first step, from 0 to 1. */
  share: number;
  /** Passed over by the team, so it says nothing about who went on. */
  skipped: boolean;
  /** After this step the route lost the most players: how many went no further, of how many who had come this far. */
  stopped: Readonly<{ count: number; of: number }> | null;
}>;

/** A category in order, step by step, and how many it lost where it lost the most. */
export type Route = Readonly<{
  id: string;
  name: Bilingual;
  steps: readonly RouteStep[];
  lost: number;
}>;

/** With fewer steps than this nobody can stop between two of them. */
const LEAST_STEPS = 2;

/**
 * The steps of a category in the builder's order. A skipped step is passed over (players move on without it), and a flash
 * quest or a live poll is left out: it takes no part in the order. Of equal losses the first one counts.
 */
function routeOf({ id, name, quests }: Category): Route {
  const steps = quests.filter(({ step }) => step);
  const walked = steps.filter(({ skipped }) => !skipped);
  const first = walked[0]?.done ?? 0;
  const losses = walked.slice(1).map((step, index) => {
    const from = walked[index];
    const of = from?.done ?? 0;
    return { after: from?.id, count: Math.max(0, of - step.done), of };
  });
  const lost = Math.max(0, ...losses.map(({ count }) => count));
  const largest = lost === 0 ? undefined : losses.find(({ count }) => count === lost);
  return {
    id,
    name,
    lost,
    steps: steps.map((step) => ({
      id: step.id,
      title: step.title,
      done: step.done,
      share: first === 0 ? 0 : Math.min(1, step.done / first),
      skipped: step.skipped,
      stopped: largest?.after === step.id ? { count: largest.count, of: largest.of } : null,
    })),
  };
}

/** The routes of an event: its categories in order. One in any order has no next step, so nobody stops in it. */
export const routesOf = (data: QuestsAnalytics): readonly Route[] =>
  data.categories
    .filter(({ inOrder }) => inOrder)
    .map(routeOf)
    .filter(({ steps }) => steps.length >= LEAST_STEPS);

/** The route that lost the most players, the first one while none lost any. */
export const hardestOf = (routes: readonly Route[]): Route | undefined =>
  routes.toSorted((first, second) => second.lost - first.lost)[0];

/** A quest in the popularity lists. */
export type QuestRow = Readonly<{
  id: string;
  title: Bilingual;
  category: Bilingual;
  done: number;
  percent: number | null;
}>;

/**
 * Every visible quest by how many players completed it, most first (the builder's order breaks a tie), and the two
 * short lists of FR-1204: the most popular, and the least popular among the rest.
 */
export function popularity(data: QuestsAnalytics): Readonly<{
  all: readonly QuestRow[];
  most: readonly QuestRow[];
  least: readonly QuestRow[];
}> {
  const rows = data.categories.flatMap((category) =>
    category.quests.map((quest): QuestRow => ({
      id: quest.id,
      title: quest.title,
      category: category.name,
      done: quest.done,
      percent: percentOf(quest.done, data.joined),
    })),
  );
  const all = rows.toSorted((first, second) => second.done - first.done);
  const most = all.slice(0, PANEL_ROWS);
  const least = all.slice(PANEL_ROWS).slice(-PANEL_ROWS).toReversed();
  return { all, most, least };
}

/** The ticks of a count axis: whole numbers from 0 up past `max`, at most five, with a step of 1, 2 or 5 times a power of ten. */
export function axisTicks(max: number): readonly number[] {
  const top = Math.max(1, max);
  const rough = top / 4;
  const power = Math.max(1, 10 ** Math.floor(Math.log10(rough)));
  const lead = rough / power;
  const step = (lead <= 1 ? 1 : lead <= 2 ? 2 : lead <= 5 ? 5 : 10) * power;
  const ticks = [0];
  while ((ticks.at(-1) ?? 0) < top) {
    ticks.push((ticks.at(-1) ?? 0) + step);
  }
  return ticks;
}

const LOCALES: Readonly<Record<Language, string>> = {
  // Gregorian dates and Western digits in Arabic too (ADR-018).
  ar: "ar-u-ca-gregory-nu-latn",
  en: "en-GB",
};

const utcOf = (at: string): number =>
  Date.UTC(
    Number(at.slice(0, 4)),
    Number(at.slice(5, 7)) - 1,
    Number(at.slice(8, 10)),
    Number(at.slice(11, 13)),
    Number(at.slice(14, 16)),
  );

/** A bucket's start as the event's own clock shows it: with the year when `long`, with the time for an hourly bucket. */
export function bucketLabel(
  at: string,
  unit: Participation["unit"],
  language: Language,
  long: boolean,
): string {
  const text = new Intl.DateTimeFormat(LOCALES[language], {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    ...(long ? { year: "numeric" } : {}),
    ...(unit === "hour" ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } : {}),
  }).format(utcOf(at));
  return withArabicComma(text, language);
}

/** One point of a line over time: where it stands, its value, and its moment in words, with the year and without. */
export type SeriesPoint = Readonly<{ x: number; value: number; label: string; short: string }>;
