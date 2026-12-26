import { formatNumber, toLocalInput, type Language, type MessageKey } from "@questify/shared";
import { IDEA_ART, questArt } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import type { ActivityEntry, ActivityPage } from "#src/event/activity-api.ts";
import { firstWords } from "#src/event/first-bonus.ts";
import { prizeArt } from "#src/event/prize-art.ts";
import { textIn } from "#src/i18n/text.ts";
import type { Translate } from "#src/i18n/words.ts";
import { streakHistoryLabel } from "#src/streaks/event-streak.ts";

/** A line that waits for the event team's word (FR-409): its points are not the player's yet. */
export const waits = ({ points }: ActivityEntry): boolean => points !== undefined;

/** The desk gave a prize out. It was paid for when it was reserved, so nothing moves with it. */
const HANDOVER = "handover";

/** Whether the desk's seal stands where another line has its amount: the prize is in the player's hands. */
export const isSealed = ({ kind }: ActivityEntry): boolean => kind === HANDOVER;

/** Whether an entry has something to tell: that points moved, that some wait, or that a prize was collected. */
export const tells = (entry: ActivityEntry): boolean =>
  entry.scoreDelta !== 0 || entry.balanceDelta !== 0 || waits(entry) || isSealed(entry);

/**
 * The record after its first page was read again. What was read below that page stays as long as the two still meet, so a
 * long list does not fall back to its start; the lines that wait are always those of the newest answer.
 */
export function withFirst(held: ActivityPage | null, page: ActivityPage): ActivityPage {
  if (held === null) return page;
  const fresh = new Set(page.entries.map(({ id }) => id));
  const settled = held.entries.filter((entry) => !waits(entry));
  const older = settled.filter(({ id }) => !fresh.has(id));
  if (older.length === 0 || older.length === settled.length) return page;
  return { entries: [...page.entries, ...older], nextCursor: held.nextCursor };
}

/** The record with the page that begins at `cursor` under it; one that no longer fits its end is dropped. */
export function withNext(held: ActivityPage, cursor: string, page: ActivityPage): ActivityPage {
  if (held.nextCursor !== cursor) return held;
  return { entries: [...held.entries, ...page.entries], nextCursor: page.nextCursor };
}

/** The lines of one day, in the event's own zone. */
export type Day = Readonly<{ day: string; entries: readonly ActivityEntry[] }>;

export function daysOf(entries: readonly ActivityEntry[], zone: string): readonly Day[] {
  const days = new Map<string, ActivityEntry[]>();
  for (const entry of entries) {
    const day = toLocalInput(new Date(entry.at), zone).slice(0, 10);
    days.set(day, [...(days.get(day) ?? []), entry]);
  }
  return [...days].map(([day, lines]) => ({ day, entries: lines }));
}

/** What became of a prize. It stands under its name. */
const PRIZE: Readonly<Record<string, MessageKey>> = {
  redeem: "souk.lineReserved",
  redeem_return: "souk.lineReturned",
  [HANDOVER]: "souk.linePickedUp",
};

/** The picture of a line that is not about a quest or a prize. */
const KIND_ART: Readonly<Record<string, ArtName>> = {
  [HANDOVER]: IDEA_ART.prizeDesk,
  streak: IDEA_ART.streak,
  session: IDEA_ART.agenda,
  welcome: IDEA_ART.invitation,
  community: IDEA_ART.light,
  bonus: "flag-up",
  award: "op-award",
};

/** The prize, the quest or the kind of change it was, and the event's own coin where none of them says more. */
export function historyArt(
  entry: ActivityEntry,
  typeOf: (questId: string) => string | undefined,
  coin: ArtName,
): ArtName {
  const { kind, title, questId } = entry;
  if (PRIZE[kind] !== undefined && title !== null) return prizeArt(title);
  const named = KIND_ART[kind];
  if (named !== undefined) return named;
  if (questId === undefined) return coin;
  // Only what a player sends in is looked at before it counts.
  return questArt(typeOf(questId) ?? (waits(entry) ? "submission" : "")).icon;
}

/** The kinds with words of their own (migration 0030): the staff's reason is never shown to the player. */
const WORDS: Readonly<Record<string, MessageKey>> = {
  welcome: "history.welcome",
  award: "history.award",
  removal: "history.removal",
  community: "history.community",
};

/** The kinds that need no more than the name of what they were for. */
const NAMED: ReadonlySet<string> = new Set(["quest", "session", "bonus", "pending"]);

/** What a line says whatever it was for; null when its name has to say it. */
function fixedWords(entry: ActivityEntry, t: Translate, language: Language) {
  const { kind, bonusSlots, streakDays } = entry;
  if (kind === "first_bonus" && bonusSlots !== null)
    return firstWords(bonusSlots, "history.firstBonus", t, language);
  if (kind === "streak" && streakDays !== null) return streakHistoryLabel(t, streakDays);
  const words = WORDS[kind];
  return words === undefined ? null : t(words);
}

/** The words of a line: its title, and under it what it was for when the title does not say so already. */
export function historyWords(
  entry: ActivityEntry,
  t: Translate,
  language: Language,
): Readonly<{ title: string; about: string | null }> {
  const { kind } = entry;
  const name = entry.title === null ? null : textIn(entry.title, language);
  const fixed = fixedWords(entry, t, language);
  if (fixed !== null) return { title: fixed, about: name };
  const prize = PRIZE[kind];
  if (name === null) return { title: t(prize ?? "history.other"), about: null };
  if (prize !== undefined) return { title: name, about: t(prize) };
  if (!NAMED.has(kind)) return { title: t("history.other"), about: name };
  return { title: name, about: kind === "bonus" ? t("town.stageDone") : null };
}

/**
 * A signed amount with Western digits: "+10", "-50". It is held apart, so an Arabic line shows the sign before the number,
 * and a time that follows after it.
 */
export const signed = (value: number, language: Language): string =>
  isolatedLtr(
    `${value > 0 ? "+" : value < 0 ? "-" : ""}${formatNumber(Math.abs(value), language)}`,
  );

/** What a line moved: the balance, which is spent, or only the points the ranking counts. */
export type Moved = Readonly<{
  amount: number;
  /** It is in the balance, so the coin stands beside it (ADR-873). */
  spendable: boolean;
  /** What it took from or gave to the ranking, where that is another amount. */
  ranked: number | null;
}>;

/** Null when nothing moved: a zero is not an amount, and what waits for review is not booked yet. */
export function movedBy({ scoreDelta, balanceDelta }: ActivityEntry): Moved | null {
  if (scoreDelta === 0 && balanceDelta === 0) return null;
  if (balanceDelta === 0) return { amount: scoreDelta, spendable: false, ranked: null };
  const other = scoreDelta !== 0 && scoreDelta !== balanceDelta;
  return { amount: balanceDelta, spendable: true, ranked: other ? scoreDelta : null };
}
