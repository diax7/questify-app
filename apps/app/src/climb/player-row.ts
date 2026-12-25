import { formatNumber, joinList, termFor, type EventTerms } from "@questify/shared";
import { router } from "expo-router";
import { Platform } from "react-native";
import type { NextPlace } from "#src/climb/next-place.ts";
import { amountText } from "#src/event/amount.ts";
import { useEvent, useTerms } from "#src/event/EventContext.tsx";
import { rowNames, withLevel, type ShownRow } from "#src/event/ranking.ts";
import { useI18n, type I18n } from "#src/i18n/provider.tsx";

type Speaks = Pick<I18n, "t" | "language">;

/** Who a row names aloud, as it does to the eye: the username, the full name, or both (FR-1842). */
function spokenName(row: ShownRow): string {
  const names = rowNames(row);
  if (names === null) return "";
  const { first, second } = names;
  return second === null ? first : `${first} (${second})`;
}

/** The words a screen reader says for a row: the place, who, the score when the row has one, and the title worn. */
function rowLabel(row: ShownRow, { t, language }: Speaks, terms: EventTerms): string {
  if (row.hidden) return t("ranking.rowLabelHidden", { rank: row.rank });
  const title = row.equipment?.title == null ? "" : `، ${row.equipment.title.name[language]}`;
  const username = spokenName(row);
  // The words bring an "@" of their own, for a name that has none.
  const say: Speaks["t"] = (key, more) =>
    t(key, { rank: row.rank, username, ...more }).replace(`@${username}`, () => username);
  if (row.score === null)
    return `${say(row.isMe ? "ranking.rowLabelMeRankOnly" : "ranking.rowLabelRankOnly")}${title}`;
  const score = formatNumber(row.score, language);
  const currency = termFor(terms.currency, language, row.score);
  return `${say(row.isMe ? "ranking.rowLabelMe" : "ranking.rowLabel", { score, currency })}${title}`;
}

/** What the mark of a place is called: which place it is, and whose when it is the reader's own. */
export const placeSaid = (
  { rank, isMe }: Readonly<{ rank: number; isMe: boolean }>,
  { t, language }: Speaks,
): string =>
  t(isMe ? "ranking.rowLabelMeRankOnly" : "town.rank", { rank: formatNumber(rank, language) });

/** What a player of the ranking is to a finger and to a screen reader. */
export type RowPress = Readonly<{
  role: "button" | "text";
  /** All a row says, in one sentence. Undefined in a browser: there it is called by what one sees in it, and by `said`. */
  label: string | undefined;
  /** What the pictures in it are called there: the mark of the place, and the crest of the level. */
  said: Readonly<{ place: string; level: string | undefined }> | undefined;
  /** The way to their profile; undefined for a player this reader blocked. */
  open: (() => void) | undefined;
}>;

/** What is still missing to the next place, aloud: with the word for the points. */
const nextSaid = (next: NextPlace, { t, language }: Speaks, terms: EventTerms): string =>
  t("town.toPlaceSaid", {
    amount: amountText(t, terms, language, next.points),
    place: formatNumber(next.place, language),
  });

function wordsOf(
  row: ShownRow,
  next: NextPlace | null,
  i18n: Speaks,
  terms: EventTerms,
): Pick<RowPress, "label" | "said"> {
  const { t, language } = i18n;
  const { level } = row;
  if (Platform.OS !== "web") {
    const label = withLevel(rowLabel(row, i18n, terms), level, t, language);
    const more = next === null ? [] : [nextSaid(next, i18n, terms)];
    return { label: joinList([label, ...more], language), said: undefined };
  }
  const crest = level === undefined ? undefined : t("level.number", { level });
  return { label: undefined, said: { place: placeSaid(row, i18n), level: crest } };
}

/** `next`: what the player's own row says about the place before it. */
export function useRowPress(row: ShownRow, next: NextPlace | null = null): RowPress {
  const words = wordsOf(row, next, useI18n(), useTerms());
  const { eventId } = useEvent();
  if (row.hidden) return { role: "text", ...words, open: undefined };
  return {
    role: "button",
    ...words,
    // The profile knows the event it was opened from, so a report of the name reaches its team.
    open: () =>
      router.push({
        pathname: "/people/[username]",
        params: { username: row.username, event: eventId },
      }),
  };
}
