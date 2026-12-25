import { formatNumber, toLocalInput, type Language, type MessageKey } from "@questify/shared";
import { IDEA_ART, questArt } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import type { ActivityEntry, ActivityPage } from "#src/event/activity-api.ts";
import { prizeArt } from "#src/event/prize-art.ts";
import { textIn } from "#src/i18n/text.ts";
import type { Translate } from "#src/i18n/words.ts";
import { streakHistoryLabel } from "#src/streaks/event-streak.ts";

/** A line that waits for the event team's word (FR-409): its points are not the player's yet. */
export const waits = ({ points }: ActivityEntry): boolean => points !== undefined;

/** The desk gave a prize out. It was paid for when it was reserved, so nothing moves with it. */
const HANDOVER = "handover";

/** Whether an entry has something to tell: that points moved, that some wait, or that a prize was collected. */
export const tells = (entry: ActivityEntry): boolean =>
  entry.scoreDelta !== 0 || entry.balanceDelta !== 0 || waits(entry) || entry.kind === HANDOVER;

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

/** The kinds that are said together with the name of the prize. */
const SENTENCES: Readonly<Record<string, MessageKey>> = {
  redeem: "history.redeem",
  redeem_return: "history.redeemReturn",
  [HANDOVER]: "souk.collected",
};

/** The picture of a line that is not about a quest or a prize. */
const KIND_ART: Readonly<Record<string, ArtName>> = {
  [HANDOVER]: IDEA_ART.prizeDesk,
  pending: IDEA_ART.time,
  streak: IDEA_ART.streak,
  session: IDEA_ART.agenda,
  welcome: IDEA_ART.invitation,
  community: IDEA_ART.light,
  bonus: "flag-up",
  award: "op-award",
};

/** The prize, the quest or the kind of change it was, and the event's own coin where none of them says more. */
export function historyArt(
  { kind, title, questId }: ActivityEntry,
  typeOf: (questId: string) => string | undefined,
  coin: ArtName,
): ArtName {
  if (SENTENCES[kind] !== undefined && title !== null) return prizeArt(title);
  const named = KIND_ART[kind];
  if (named !== undefined || questId === undefined) return named ?? coin;
  return questArt(typeOf(questId) ?? "").icon;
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
function fixedWords(entry: ActivityEntry, t: Translate, slots: string) {
  const { kind, bonusSlots, streakDays, title } = entry;
  if (kind === HANDOVER && title === null) return t("souk.pickedUp");
  if (kind === "first_bonus" && bonusSlots !== null) return t("history.firstBonus", { slots });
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
  const { kind, bonusSlots } = entry;
  const name = entry.title === null ? null : textIn(entry.title, language);
  const fixed = fixedWords(entry, t, formatNumber(bonusSlots ?? 0, language));
  if (fixed !== null) return { title: fixed, about: name };
  const sentence = SENTENCES[kind];
  if (name === null) return { title: t("history.other"), about: null };
  if (sentence !== undefined) return { title: t(sentence, { title: name }), about: null };
  if (!NAMED.has(kind)) return { title: t("history.other"), about: name };
  return { title: name, about: kind === "bonus" ? t("town.stageDone") : null };
}

/**
 * A signed amount with Western digits: "+10", "-50". It starts with a left-to-right mark, so an Arabic line still shows
 * the sign before the number.
 */
export const signed = (value: number, language: Language): string =>
  `\u200E${value > 0 ? "+" : value < 0 ? "-" : ""}${formatNumber(Math.abs(value), language)}`;

/** What a line moved: the balance, which is spent, or only the points the ranking counts. */
export type Moved = Readonly<{
  amount: number;
  /** It is in the balance, so the coin stands beside it (ADR-873). */
  spendable: boolean;
  /** What it took from or gave to the ranking, where that is another amount. */
  ranked: number | null;
}>;

/** Null when nothing moved: a zero is not an amount. */
export function movedBy({ scoreDelta, balanceDelta, points }: ActivityEntry): Moved | null {
  if (points !== undefined) return { amount: points, spendable: false, ranked: null };
  if (scoreDelta === 0 && balanceDelta === 0) return null;
  if (balanceDelta === 0) return { amount: scoreDelta, spendable: false, ranked: null };
  const other = scoreDelta !== 0 && scoreDelta !== balanceDelta;
  return { amount: balanceDelta, spendable: true, ranked: other ? scoreDelta : null };
}
