import {
  consoleOverviewAnswerSchema,
  joinList,
  localParts,
  type ConsoleOverview,
  type Language,
  type MessageKey,
} from "@questify/shared";
import { clockIn } from "#src/lib/clock.ts";
import { SAUDI_ZONE } from "#src/lib/console-questify.ts";
import { translatorFor } from "#src/lib/language.ts";

/** A server one version older names no parts. */
const todaySchema = consoleOverviewAnswerSchema.partial({ parts: true });

/** The overview as the console's first page reads it: a part that the server could not read is missing. */
export type TodayAnswer = ReturnType<(typeof todaySchema)["parse"]>;

export function readToday(body: unknown): TodayAnswer | null {
  const parsed = todaySchema.safeParse(body);
  return parsed.success ? parsed.data : null;
}

export type QueueName = keyof ConsoleOverview["queues"];

/** The one thing said under a queue's name: how long its answer is overdue, when the next is due, or how old the oldest is. */
export type QueueFact = Readonly<{ kind: "overdue" | "next" | "oldest"; at: string }>;

/** One queue as Today shows it. `count` is null when the server could not read it, which is never taken for none. */
export type QueueLine = Readonly<{
  queue: QueueName;
  count: number | null;
  urgent: boolean;
  fact: QueueFact | null;
}>;

export const QUEUE_NAMES: Readonly<Record<QueueName, MessageKey>> = {
  activation: "hq.queue.activation",
  features: "hq.queue.features",
  invitations: "hq.queue.invitations",
  reports: "hq.queue.reports",
  flags: "hq.queue.flags",
  tickets: "hq.queue.tickets",
  readiness: "hq.queue.readiness",
  content: "hq.queue.content",
};

const NAMES = Object.keys(QUEUE_NAMES) as readonly QueueName[];
const DAY_MS = 86_400_000;

/** What the server says of one queue: only the reports are urgent or due, only the checklists have a next start. */
type Said = Readonly<{
  count: number;
  oldestAt: string | null;
  urgent?: number | undefined;
  dueAt?: string | null | undefined;
  nextAt?: string | null | undefined;
}>;

function factOf({ dueAt, nextAt, oldestAt }: Said, asked: number): QueueFact | null {
  if (typeof dueAt === "string" && Date.parse(dueAt) < asked) {
    return { kind: "overdue", at: dueAt };
  }
  if (typeof nextAt === "string") {
    return { kind: "next", at: nextAt };
  }
  return oldestAt === null ? null : { kind: "oldest", at: oldestAt };
}

function lineOf(queue: QueueName, said: Said | undefined, asked: number): QueueLine {
  return said === undefined
    ? { queue, count: null, urgent: false, fact: null }
    : { queue, count: said.count, urgent: (said.urgent ?? 0) > 0, fact: factOf(said, asked) };
}

/** Among those with something in them: the next start within a day, then who has waited longest, then the rest. */
function pressing(fact: QueueFact | null, asked: number): readonly [number, number] {
  if (fact === null) {
    return [4, 0];
  }
  const at = Date.parse(fact.at);
  if (fact.kind === "oldest") {
    return [2, at];
  }
  return at - asked <= DAY_MS ? [1, at] : [3, at];
}

/** Urgent and overdue first, then as they press, then what the server could not read, then those with nothing in them. */
function placeOf({ count, urgent, fact }: QueueLine, asked: number): readonly [number, number] {
  if (count === null) {
    return [5, 0];
  }
  if (count === 0) {
    return [6, 0];
  }
  return urgent || fact?.kind === "overdue" ? [0, 0] : pressing(fact, asked);
}

/** Every queue, the most pressing first; the ones that press alike keep the order of their names. */
export function queuesOf({ queues, at }: Pick<TodayAnswer, "queues" | "at">): readonly QueueLine[] {
  const asked = Date.parse(at);
  return NAMES.map((queue) => lineOf(queue, queues[queue], asked))
    .map((line) => ({ line, place: placeOf(line, asked) }))
    .toSorted((one, other) => one.place[0] - other.place[0] || one.place[1] - other.place[1])
    .map(({ line }) => line);
}

/** What is wrong with the system in a few words ("1 down, 2 to check"), that nobody knows, or null when all is well. */
export function systemText(health: TodayAnswer["health"], language: Language): string | null {
  const t = translatorFor(language);
  if (health === undefined) {
    return t("state.failed");
  }
  const down = health.filter(({ state }) => state === "down").length;
  const check = health.filter(({ state }) => state === "warning").length;
  const form = down === 1 ? "one" : down === 2 ? "two" : "few";
  const said = [
    ...(down === 0 ? [] : [t(`hq.system.down.${form}`, { count: down })]),
    ...(check === 0 ? [] : [t("hq.system.check", { count: check })]),
  ];
  return said.length === 0 ? null : joinList(said, language);
}

/** The server reads each part again within half a minute; one this much older than the answer is what it said last. */
const OLD_MS = 120_000;

/** Since when a part is what the server said last, because it could not be read anew; null while it is fresh. */
export function oldSince(
  { at, parts }: Pick<TodayAnswer, "at" | "parts">,
  part: keyof NonNullable<TodayAnswer["parts"]>,
): string | null {
  const read = parts?.[part] ?? null;
  return read !== null && Date.parse(at) - Date.parse(read) > OLD_MS ? read : null;
}

/** The calendar day of a moment in Saudi time, as a number of days. */
function saudiDay(at: number): number {
  const { year, month, day } = localParts(new Date(at), SAUDI_ZONE);
  return Date.UTC(year, month - 1, day) / DAY_MS;
}

const locale = (language: Language): string =>
  language === "ar" ? "ar-u-ca-gregory-nu-latn" : "en-GB";

/** A moment near today in few letters: its time when it is today in Saudi Arabia, else its day ("14:20", "27 Dec"). */
export function momentText(iso: string, now: number, language: Language): string {
  const at = Date.parse(iso);
  if (saudiDay(at) === saudiDay(now)) {
    return clockIn(new Date(at), SAUDI_ZONE);
  }
  return new Intl.DateTimeFormat(locale(language), {
    timeZone: SAUDI_ZONE,
    day: "numeric",
    month: "short",
  }).format(at);
}

const saudiYear = (at: number): number => localParts(new Date(at), SAUDI_ZONE).year;

/** When it was, short enough to stand in a column: "22 Dec, 12:14", with its year when that is another one. */
export function stampText(iso: string, now: number, language: Language): string {
  const at = Date.parse(iso);
  const day = new Intl.DateTimeFormat(locale(language), {
    timeZone: SAUDI_ZONE,
    day: "numeric",
    month: "short",
    ...(saudiYear(at) === saudiYear(now) ? {} : { year: "numeric" }),
  }).format(at);
  return `${day}${language === "ar" ? "،" : ","} ${clockIn(new Date(at), SAUDI_ZONE)}`;
}

const headed = (words: string, language: Language): string =>
  words.charAt(0).toLocaleUpperCase(language) + words.slice(1);

/** Whole days from now in words: "tomorrow", "yesterday", "in 3 days", «بعد 3 أيام». */
const daysAway = (days: number, language: Language): string =>
  new Intl.RelativeTimeFormat(`${language}-u-nu-latn`, { numeric: "auto" }).format(days, "day");

/** The day of a moment as a heading: "Today", "Yesterday", "22 December", with its year when it is another one. */
export function dayTitle(iso: string, now: number | null, language: Language): string {
  const at = Date.parse(iso);
  const days = now === null ? null : saudiDay(at) - saudiDay(now);
  if (days === 0 || days === -1) {
    return headed(daysAway(days, language), language);
  }
  return new Intl.DateTimeFormat(locale(language), {
    timeZone: SAUDI_ZONE,
    day: "numeric",
    month: "long",
    ...(now === null || saudiYear(at) !== saudiYear(now) ? { year: "numeric" } : {}),
  }).format(at);
}

/** Things that happened, in the order they came in, under the day in Saudi Arabia each happened on. */
export function byDay<Item>(
  items: readonly Item[],
  momentOf: (item: Item) => string,
): readonly Readonly<{ at: string; items: readonly Item[] }>[] {
  const days: { day: number; at: string; items: Item[] }[] = [];
  for (const item of items) {
    const at = momentOf(item);
    const day = saudiDay(Date.parse(at));
    const last = days.at(-1);
    if (last?.day === day) {
      last.items.push(item);
    } else {
      days.push({ day, at, items: [item] });
    }
  }
  return days;
}

/** Starts within three days, or should have started already: near enough to stand out in a list of events. */
export const isNear = (startsAt: string, now: number): boolean =>
  Date.parse(startsAt) - now <= 3 * DAY_MS;

/** How far ahead a moment is, by the calendar: its time today, then "Tomorrow", "In 3 days", «بعد 3 أيام». */
export function aheadText(iso: string, now: number, language: Language): string {
  const at = Date.parse(iso);
  const days = saudiDay(at) - saudiDay(now);
  if (days <= 0) {
    return momentText(iso, now, language);
  }
  return headed(daysAway(days, language), language);
}
