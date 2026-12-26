import {
  formatEventTime,
  formatNumber,
  type EventTerms,
  type Language,
  type MessageKey,
} from "@questify/shared";
import { CURRENCY_ART, IDEA_ART, rewardArt } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import { completedText, knownIcon } from "#src/event/amount.ts";
import type { Award } from "#src/event/award.ts";
import { firstWords } from "#src/event/first-bonus.ts";
import type { ItemGiven, ItemOutcome } from "#src/event/quests-api.ts";
import { textIn } from "#src/i18n/text.ts";
import type { Translate } from "#src/i18n/words.ts";

/** The language of a text with the event's words in it, and whether the event shows a ranking. */
export type Speech = Readonly<{
  t: Translate;
  language: Language;
  terms: EventTerms;
  ranked: boolean;
}>;

/** Keeps a number with its sign together in a line of Arabic (U+2066 … U+2069). */
const whole = (text: string): string => `\u2066${text}\u2069`;

/** "+60", as everywhere beside the event's coin. */
export const plus = (points: number, language: Language): string =>
  whole(`+${formatNumber(points, language)}`);

/** "×2", for points that a double-points time doubles. */
export const times = (multiplier: number, language: Language): string =>
  whole(`×${formatNumber(multiplier, language)}`);

/** "15 × 2", how the amount above it came about; null for a quest that paid what it always pays. */
export function sumOf({ points, boosted }: Award, language: Language): string | null {
  if (boosted === null || points <= 0) return null;
  const base = points / boosted;
  return Number.isInteger(base)
    ? whole(`${formatNumber(base, language)} × ${formatNumber(boosted, language)}`)
    : times(boosted, language);
}

/** What stands right under the points: how a doubled amount came about, and that somebody else has the bonus. */
export const besideOf = (award: Award, { t, language }: Speech): string[] =>
  [sumOf(award, language) ?? "", award.firstGone ? t("moment.bonusGone") : ""].filter(
    (line) => line !== "",
  );

/** What stands large under the seal: the points, or in words what came instead of them. */
export type Heading = Readonly<
  { kind: "points"; points: number } | { kind: "words"; text: string }
>;

export function headingOf(award: Award, { t, language }: Speech): Heading {
  if (award.mode === "waiting") return { kind: "words", text: t("town.inReview") };
  if (award.mode === "again") return { kind: "words", text: t("scanner.alreadyRecorded") };
  if (award.points > 0) return { kind: "points", points: award.points };
  if (award.quiz !== null) return { kind: "words", text: t("play.quiz.result", award.quiz) };
  const title = award.quest === null ? "" : textIn(award.quest.title, language);
  return { kind: "words", text: title === "" ? t("questsTab.done") : title };
}

/** The small lines under it: which quest it was, how the quiz went, whom they met, that it was another event's. */
export function linesOf(award: Award, speech: Speech): string[] {
  const { t, language } = speech;
  const heading = headingOf(award, speech);
  const title = award.quest === null ? "" : textIn(award.quest.title, language);
  return [
    heading.kind === "words" && heading.text === title ? "" : title,
    award.quiz !== null && heading.kind === "points" ? t("play.quiz.result", award.quiz) : "",
    award.met === null ? "" : t("meet.youMet", { name: award.met }),
    award.paidIn === "elsewhere" ? t("scanner.otherEvent") : "",
  ].filter((line) => line !== "");
}

export type SealRow = Readonly<{
  key: "item" | "level" | "first" | "streak" | "rank";
  /** Its picture; in its stead the crest of a new level, or the player's own place among the first. */
  lead: Readonly<{ art: ArtName } | { level: number } | { place: string }>;
  title: string;
  note?: string;
  /** What it changed: points with the coin of the purse they went into, or the place in the ranking. */
  end?: Readonly<{ text: string; coin?: ArtName; said?: string }>;
}>;

/** Why a prize is not there to collect; the points were paid all the same (FR-1617). */
const GONE: Readonly<Record<Exclude<ItemOutcome, "pending">, MessageKey>> = {
  out_of_stock: "questsTab.itemOut",
  claim_closed: "questsTab.itemClosed",
};

/** An item with what happens to it now: until when it waits at the desk, or that it is gone. */
export function itemRow(item: ItemGiven, { t, language }: Pick<Speech, "t" | "language">): SealRow {
  const { name, outcome, until } = item;
  const both = { ar: name.ar ?? "", en: name.en ?? "" };
  const row = {
    key: "item",
    lead: { art: rewardArt({ name: both, kind: "item" }) },
    title: textIn(name, language),
  } as const;
  if (outcome !== "pending") return { ...row, note: t(GONE[outcome], { item: row.title }) };
  if (until === null) return row;
  const deadline = formatEventTime(new Date(until.at), until.timeZone, language);
  return { ...row, note: t("win.collectBy", { deadline }) };
}

/** "#9 → #6", in the direction the page is read. A place that got worse is never held up to a player. */
function placeText(before: number | null, now: number, language: Language): string {
  const place = (rank: number) => whole(`#${formatNumber(rank, language)}`);
  if (before === null || before <= now) return place(now);
  return `${place(before)} ${language === "ar" ? "←" : "→"} ${place(now)}`;
}

/** What a bonus paid into the same purse. */
const paidEnd = (points: number, { t, language, terms }: Speech): NonNullable<SealRow["end"]> => ({
  text: plus(points, language),
  coin: CURRENCY_ART[knownIcon(terms.currency.icon)],
  said: completedText(t, terms, language, points),
});

/** Whether the player's new place belongs on this seal: the event shows its ranking, and it was this event that paid. */
const showsRank = (award: Award, ranked: boolean): boolean =>
  ranked && award.mode === "won" && award.paidIn === "here";

/** One kind of win as its row, or null for a quest that did not bring it. */
type RowOf = (award: Award, speech: Speech) => SealRow | null;

const levelRow: RowOf = ({ level }, { t, language }) =>
  level === null
    ? null
    : {
        key: "level",
        lead: { level: level.level },
        title: [t("level.number", { level: level.level }), level.title[language]].join(" · "),
      };

const firstRow: RowOf = ({ first }, speech) =>
  first === null
    ? null
    : {
        key: "first",
        lead: { place: formatNumber(first.place, speech.language) },
        title: firstWords(first.slots, "moment.first", speech.t, speech.language),
        end: paidEnd(first.points, speech),
      };

const streakRow: RowOf = ({ streak }, speech) =>
  streak === null
    ? null
    : {
        key: "streak",
        lead: { art: IDEA_ART.streak },
        title: speech.t("moment.streak", { days: formatNumber(streak.days, speech.language) }),
        end: paidEnd(streak.points, speech),
      };

const rankRow: RowOf = (award, { t, language, ranked }) =>
  award.rank === null || !showsRank(award, ranked)
    ? null
    : {
        key: "rank",
        lead: { art: IDEA_ART.ranking },
        title: t("nav.ranking"),
        end: {
          text: placeText(award.before.rank, award.rank, language),
          said: t("recap.rank", { rank: award.rank }),
        },
      };

const ROWS: readonly RowOf[] = [
  // First what can be missed: a prize waits at the desk, and only for a while.
  ({ item }, speech) => (item === null ? null : itemRow(item, speech)),
  levelRow,
  firstRow,
  streakRow,
  rankRow,
];

/** Every other win of the same quest, each on its own row. A finished stage has a moment of its own instead. */
export const rowsOf = (award: Award, speech: Speech): SealRow[] =>
  ROWS.map((row) => row(award, speech)).filter((row) => row !== null);

/** The one sentence a screen reader says when the seal lands: the quest, what it paid, the new level and place. */
export function spokenOf(award: Award, speech: Speech): string {
  const { t, language, terms, ranked } = speech;
  const heading = headingOf(award, speech);
  const said = [
    ...linesOf(award, speech).slice(0, 1),
    heading.kind === "points" ? completedText(t, terms, language, heading.points) : heading.text,
    ...besideOf(award, speech),
    award.level === null ? "" : t("level.number", { level: award.level.level }),
    award.rank !== null && showsRank(award, ranked) ? t("recap.rank", { rank: award.rank }) : "",
  ];
  return said.filter((part) => part !== "").join(". ");
}
