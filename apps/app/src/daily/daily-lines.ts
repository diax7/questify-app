import {
  toLocalInput,
  type DailyChallenge,
  type DailyWordGame,
  type Language,
  type MessageKey,
  type OwnDaily,
} from "@questify/shared";
import { MAX_ATTEMPTS } from "#src/daily/daily-state.ts";
import type { MoveNotice } from "#src/daily/daily-flow.ts";
import { startText } from "#src/event/when.ts";
import type { Translate } from "#src/i18n/words.ts";

const DAY_MS = 86_400_000;
/** The Questify day starts at 04:00 in Riyadh (ADR-307), which is 01:00 UTC all year. */
const DAY_STARTS_MS = 3_600_000;

export type GameKind = "challenge" | "word";
type Period = Readonly<{ startsOn: string; endsOn: string }>;

const TITLES: Readonly<Record<GameKind, Readonly<{ day: MessageKey; week: MessageKey }>>> = {
  challenge: { day: "daily.challenge.title", week: "me.challengeWeek" },
  word: { day: "daily.word.title", week: "me.wordWeek" },
};

/** A game's name: today's, or this week's when one stands for the whole week (CW-19). */
export function gameTitle(kind: GameKind, period: Period | undefined, t: Translate): string {
  const week = period !== undefined && period.startsOn !== period.endsOn;
  return t(TITLES[kind][week ? "week" : "day"]);
}

/** Why a move was not taken, in the player's language. */
export const noticeText = (notice: MoveNotice, language: Language, t: Translate): string =>
  typeof notice === "string" ? t(notice) : notice[language];

/** When the next game of this kind opens: as the Questify day after the last one of this period begins. */
export const nextAt = ({ endsOn }: Pick<Period, "endsOn">): Date =>
  new Date(Date.parse(`${endsOn}T00:00:00Z`) + DAY_MS + DAY_STARTS_MS);

/**
 * That moment in the phone's own time: "Today, 04:00" or "Tomorrow, 04:00", else its day and hour. A date, never a timer
 * (ADR-300).
 */
export function nextText(
  period: Pick<Period, "endsOn">,
  now: Date,
  zone: string,
  language: Language,
  t: Translate,
): string {
  const at = nextAt(period);
  const dayOf = (moment: Date) => toLocalInput(moment, zone).slice(0, 10);
  const time = toLocalInput(at, zone).slice(11);
  if (dayOf(at) === dayOf(now)) return t("me.todayAt", { time });
  if (dayOf(at) === dayOf(new Date(now.getTime() + DAY_MS))) return t("me.tomorrowAt", { time });
  return startText(at.toISOString(), zone, language);
}

/** The period of a game that can still be played: there is one, and it is not over. */
const OPEN = {
  challenge: ({ challenge }: OwnDaily) =>
    challenge?.finished === null ? challenge.period : undefined,
  word: ({ word }: OwnDaily) => (word === null || word.play?.finished ? undefined : word.period),
} as const;

const NO_GAMES: OwnDaily = { challenge: null, word: null };
const PLACES = { challenge: "/daily-challenge", word: "/daily-word" } as const;
/** Where a finished game leads, by its name. */
export type WayOn = Readonly<{
  label: string;
  to: (typeof PLACES)[GameKind] | "/questify-quests";
}>;

/** From one game to the other while that one can still be played, else to Questify's own quests. */
export function wayOn(played: GameKind, daily: OwnDaily | null, t: Translate): WayOn {
  const other = played === "word" ? "challenge" : "word";
  const period = OPEN[other](daily ?? NO_GAMES);
  return period === undefined
    ? { label: t("questifyQuests.title"), to: "/questify-quests" }
    : { label: gameTitle(other, period, t), to: PLACES[other] };
}

/** Where the player is in the challenge, for its tile on Home. One that nobody has begun says no more than its name. */
export function challengeLine(challenge: DailyChallenge, t: Translate): string | null {
  const total = challenge.questions.length;
  if (challenge.finished !== null) {
    return t("daily.challenge.cardDone", {
      correct: challenge.finished.correct,
      total,
      xp: challenge.finished.xp,
    });
  }
  const answered = challenge.questions.filter((question) => question.answered !== null).length;
  return answered === 0 ? null : t("daily.challenge.cardProgress", { answered, total });
}

/** The same for the word: under way, or how it ended. */
export function wordLine({ play }: DailyWordGame, t: Translate): string | null {
  if (play === null) return null;
  if (play.finished === null) {
    return t("daily.word.cardProgress", { used: play.guesses.length, total: MAX_ATTEMPTS });
  }
  return play.finished.solved
    ? t("daily.word.cardSolved", { attempts: play.finished.attempts, xp: play.finished.xp })
    : t("daily.word.cardMissed");
}
