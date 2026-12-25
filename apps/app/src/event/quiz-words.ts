import type { Language, MessageKey } from "@questify/shared";
import type { QuizAnswered, QuizView } from "#src/event/plays.ts";
import { textIn } from "#src/i18n/text.ts";

type Translate = (key: MessageKey, params?: Readonly<Record<string, string | number>>) => string;

/** Right, wrong or closed for one question, with the right answer's words (FR-209, FR-210). */
export function revealText(answered: QuizAnswered, t: Translate, language: Language): string {
  const right = answered.choices.find((choice) => choice.id === answered.rightChoiceId);
  const answer = right === undefined ? "" : textIn(right.text, language);
  if (answered.right) {
    return t("play.quiz.right");
  }
  return answered.closed ? t("play.quiz.closed", { answer }) : t("play.quiz.wrong", { answer });
}

/** A paused quiz takes no new attempt, but an attempt already open goes on to its end (the server allows it). */
export const attemptAllowed = (questState: string, status: QuizView["status"]): boolean =>
  questState === "open" || status === "open";

/** The move the intro's button makes: the first question, or the next one of an attempt already begun. */
export const startAction = (status: QuizView["status"]): "start" | "next" =>
  status === "none" ? "start" : "next";

/** A quiz as the server last said it is, and when the phone heard. */
export type Served = Readonly<{ quiz: QuizView; receivedAt: number }>;

/** Of two answers about one quiz the later one, by the server's own clock. */
export function latest(one: Served | null, other: Served | null): Served | null {
  if (one === null || other === null) return one ?? other;
  return one.quiz.serverNow >= other.quiz.serverNow ? one : other;
}
