import type { MessageKey } from "@questify/shared";
import { describe, expect, it } from "vitest";
import type { QuizAnswered, QuizView } from "#src/event/plays.ts";
import {
  attemptAllowed,
  latest,
  revealText,
  startAction,
  type Served,
} from "#src/event/quiz-words.ts";

/** A translator that shows the key and its parameters, so a test pins which words and which numbers. */
const t = (key: MessageKey, params?: Readonly<Record<string, string | number>>) =>
  params === undefined ? key : `${key} ${JSON.stringify(params)}`;

const answered = (fields: Partial<QuizAnswered> = {}): QuizAnswered => ({
  position: 1,
  id: "q1",
  text: { ar: "سؤال", en: "Question" },
  choices: [
    { id: "a", text: { ar: "أ", en: "A" } },
    { id: "b", text: { ar: "ب", en: "B" } },
  ],
  choiceId: "a",
  rightChoiceId: "b",
  right: false,
  closed: false,
  ...fields,
});

describe("right, wrong or closed", () => {
  it.each<[Partial<QuizAnswered>, "ar" | "en", string]>([
    [{ right: true }, "en", "play.quiz.right"],
    [{ right: true, closed: true }, "ar", "play.quiz.right"],
    [{ right: false, closed: false }, "en", 'play.quiz.wrong {"answer":"B"}'],
    [{ right: false, closed: false }, "ar", 'play.quiz.wrong {"answer":"ب"}'],
    [{ right: false, closed: true, choiceId: null }, "en", 'play.quiz.closed {"answer":"B"}'],
    [{ right: false, closed: true, choiceId: null }, "ar", 'play.quiz.closed {"answer":"ب"}'],
    [{ rightChoiceId: "zzz" }, "en", 'play.quiz.wrong {"answer":""}'],
    [{ rightChoiceId: "zzz", closed: true }, "en", 'play.quiz.closed {"answer":""}'],
    [{ rightChoiceId: "zzz", right: true }, "en", "play.quiz.right"],
  ])("%o in %s says %s", (fields, language, expected) => {
    expect(revealText(answered(fields), t, language)).toBe(expected);
  });
});

describe("whether an attempt may go on", () => {
  it.each<[string, QuizView["status"], boolean]>([
    ["open", "none", true],
    ["open", "open", true],
    ["open", "finished", true],
    ["open", "void", true],
    ["paused", "none", false],
    ["paused", "open", true],
    ["paused", "finished", false],
    ["paused", "void", false],
    ["locked", "none", false],
    ["done", "open", true],
  ])("quest %s with a quiz %s gives %s", (state, status, expected) => {
    expect(attemptAllowed(state, status)).toBe(expected);
  });

  it.each<[QuizView["status"], "start" | "next"]>([
    ["none", "start"],
    ["open", "next"],
    ["finished", "next"],
    ["void", "next"],
  ])("the intro's button on a %s quiz makes the move %s", (status, move) => {
    expect(startAction(status)).toBe(move);
  });
});

const served = (serverNow: string): Served => ({
  quiz: { status: "open", serverNow } as QuizView,
  receivedAt: 0,
});

describe("two answers about one quiz", () => {
  const older = served("2030-01-01T10:00:00.000Z");
  const newer = served("2030-01-01T10:00:20.000Z");

  it("are told apart by the server's clock, whichever arrived last", () => {
    expect(latest(older, newer)).toBe(newer);
    expect(latest(newer, older)).toBe(newer);
    expect(latest(older, null)).toBe(older);
    expect(latest(null, newer)).toBe(newer);
    expect(latest(null, null)).toBeNull();
  });
});
