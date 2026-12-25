import {
  GAME_LEVEL_KEYS,
  formatNumber,
  targetWords,
  type Language,
  type MessageKey,
} from "@questify/shared";
import { IDEA_ART } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import type { GameSheet, NotNow, ResultAnswer, RoundAnswer } from "#src/event/games.ts";
import type { Refused } from "#src/event/outcome-text.ts";
import { spanUntil } from "#src/event/span-until.ts";

type Translate = (key: MessageKey, params?: Readonly<Record<string, string | number>>) => string;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;
const count = (value: unknown): number => (typeof value === "number" ? value : 0);

/** The level in words: "Level: Medium"; one this build does not know shows as sent. */
export function levelLine(t: Translate, level: string): string {
  const key = Object.hasOwn(GAME_LEVEL_KEYS, level)
    ? GAME_LEVEL_KEYS[level as keyof typeof GAME_LEVEL_KEYS]
    : undefined;
  return t("play.game.level", { level: key === undefined ? level : t(key) });
}

/** The attempts in words: "2 of 3 attempts left", or "Unlimited attempts". */
export function attemptsLine(
  t: Translate,
  { attempts, attemptsLeft }: Pick<GameSheet, "attempts" | "attemptsLeft">,
  language: Language,
): string {
  return attempts === null || attemptsLeft === null
    ? t("play.game.unlimited")
    : t("play.game.attemptsLeft", {
        left: formatNumber(attemptsLeft, language),
        total: formatNumber(attempts, language),
      });
}

/** Why no round came. */
export type NoRound = Exclude<RoundAnswer, { kind: "round" }>;

const NOT_NOW: Readonly<Record<NotNow["kind"], Readonly<{ art: ArtName; text: MessageKey }>>> = {
  passed: { art: IDEA_ART.done, text: "play.game.passed" },
  already_played: { art: IDEA_ART.shut, text: "play.game.alreadyPlayed" },
  no_attempts: { art: IDEA_ART.shut, text: "play.game.noAttempts" },
  cooldown: { art: IDEA_ART.time, text: "moment.nextTry" },
  update: { art: IDEA_ART.device, text: "play.game.update" },
};

/** One of the game's own reasons, which its page says with a picture; the others are said as at every quest. */
export const isNotNow = (why: NotNow | Refused): why is NotNow => Object.hasOwn(NOT_NOW, why.kind);

/** Why a game cannot be played now (FR-1807): passed, already played, no attempts left, or when the next try is. */
export function notNowOf(
  t: Translate,
  why: NotNow,
  language: Language,
  now: number,
): Readonly<{ art: ArtName; text: string }> {
  const { art, text } = NOT_NOW[why.kind];
  const params = why.kind === "cooldown" ? { span: spanUntil(why.retryAt, now, language) } : {};
  return { art, text: t(text, params) };
}

/** A short round's result beside its target (FR-217): what was found, moved, caught or scored, and what the level asks. */
function shortLines(
  t: Translate,
  answer: Extract<ResultAnswer, { kind: "short" }>,
  language: Language,
): string {
  const result = isRecord(answer.result) ? answer.result : {};
  const number = (value: unknown) => formatNumber(count(value), language);
  const target = answer.target;
  switch (target.game) {
    case "catch":
      return t("play.game.shortCatch", {
        target: number(target.caught),
        caught: number(result["caught"]),
      });
    case "tap_rush":
      return t("play.game.shortTapRush", {
        target: number(target.score),
        score: number(result["score"]),
      });
    case "memory_match":
      return `${t("play.game.shortMemory", {
        pairs: number(result["pairs"]),
        total: number(target.pairs),
        moves: number(result["moves"]),
      })} ${t("play.game.goal", { target: targetWords(t, target, language) })}`;
    case "slide_puzzle":
      return `${t("play.game.shortSlide", { moves: number(result["moves"]) })} ${t(
        "play.game.goal",
        {
          target: targetWords(t, target, language),
        },
      )}`;
  }
}

/** How a round ended that paid nothing. */
export type RoundOver = Exclude<ResultAnswer, { kind: "passed" | "waits" }>;

/** In words: what was reached beside what the level asks, that it was complete before, or that it counted as played. */
export function overLine(t: Translate, answer: RoundOver, language: Language): string {
  switch (answer.kind) {
    case "short":
      return shortLines(t, answer, language);
    case "done":
      return t("play.game.done");
    case "refused":
      return t("play.game.refused");
    case "expired":
      return t("play.game.expired");
  }
}
