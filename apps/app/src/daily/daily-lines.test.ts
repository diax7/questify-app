import {
  createTranslator,
  MESSAGES,
  type DailyChallenge,
  type DailyWordGame,
} from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  challengeLine,
  gameTitle,
  nextAt,
  nextText,
  wayOn,
  wordLine,
} from "#src/daily/daily-lines.ts";

const translate = createTranslator(MESSAGES);
const en = (key: Parameters<typeof translate>[0], params?: Record<string, string | number>) =>
  translate(key, "en", params);
const ar = (key: Parameters<typeof translate>[0], params?: Record<string, string | number>) =>
  translate(key, "ar", params);

// 2026-10-27 is a Tuesday.
const at = (iso: string) => new Date(iso);

describe("a game's name", () => {
  const day = { startsOn: "2026-10-27", endsOn: "2026-10-27" };
  const week = { startsOn: "2026-10-25", endsOn: "2026-10-31" };

  it("says today for a day and this week for a week", () => {
    expect(gameTitle("challenge", day, ar)).toBe("تحدي اليوم");
    expect(gameTitle("challenge", week, ar)).toBe("تحدي الأسبوع");
    expect(gameTitle("challenge", week, en)).toBe("This week's challenge");
    expect(gameTitle("word", day, en)).toBe("Daily word");
    expect(gameTitle("word", week, en)).toBe("This week's word");
    expect(gameTitle("word", week, ar)).toBe("كلمة الأسبوع");
  });

  it("is the usual one while the game is not known", () => {
    expect(gameTitle("word", undefined, ar)).toBe("كلمة اليوم");
  });
});

describe("when the next one opens", () => {
  const RIYADH = "Asia/Riyadh";
  const day = { endsOn: "2026-10-27" };
  const week = { endsOn: "2026-10-31" };

  it("is 04:00 in Riyadh on the day after the last one of the period", () => {
    expect(nextAt(day).toISOString()).toBe("2026-10-28T01:00:00.000Z");
    expect(nextAt(week).toISOString()).toBe("2026-11-01T01:00:00.000Z");
  });

  it("names tomorrow with its hour", () => {
    const now = at("2026-10-27T09:00:00Z");
    expect(nextText(day, now, RIYADH, "en", en)).toBe("Tomorrow, 04:00");
    expect(nextText(day, now, RIYADH, "ar", ar)).toBe("غدًا، 04:00");
  });

  it("says today after midnight, when it opens the same morning", () => {
    expect(nextText(day, at("2026-10-27T22:30:00Z"), RIYADH, "en", en)).toBe("Today, 04:00");
    expect(nextText(day, at("2026-10-27T22:30:00Z"), RIYADH, "ar", ar)).toBe("اليوم، 04:00");
  });

  it("follows the phone's own clock when it is set to another zone", () => {
    const now = at("2026-10-27T09:00:00Z");
    expect(nextText(day, now, "Europe/London", "en", en)).toBe("Tomorrow, 01:00");
    expect(nextText(day, now, "America/New_York", "en", en)).toBe("Today, 21:00");
  });

  it("gives the day of a weekly one, and never counts down", () => {
    const now = at("2026-10-27T09:00:00Z");
    const line = nextText(week, now, RIYADH, "en", en);
    expect(line).toMatch(/^Sun.*1 Nov.*04:00$/);
    expect(line).not.toMatch(/hour|minute|left|remaining/i);
    expect(nextText(week, at("2026-10-31T09:00:00Z"), RIYADH, "en", en)).toBe("Tomorrow, 04:00");
  });
});

const period = { startsOn: "2026-10-27", endsOn: "2026-10-27" };
const q = (position: number, answered: boolean) => ({
  id: `00000000-0000-4000-8000-00000000000${position}`,
  position,
  prompt: { ar: "س", en: "Q" },
  options: [
    { ar: "أ", en: "A" },
    { ar: "ب", en: "B" },
  ],
  answered: answered ? { choice: 1, correct: true, right: 1 } : null,
});
const challengeOf = (answered: number, finished: DailyChallenge["finished"] = null) => ({
  id: 1,
  period,
  sponsor: null,
  questions: [q(1, answered > 0), q(2, answered > 1), q(3, answered > 2)],
  finished,
});

describe("the challenge's tile", () => {
  it("says no more than its name while nobody has begun it", () => {
    expect(challengeLine(challengeOf(0), en)).toBeNull();
  });

  it("counts the answers so far", () => {
    expect(challengeLine(challengeOf(2), en)).toBe("2 of 3 answered");
    expect(challengeLine(challengeOf(1), ar)).toBe("أجبت عن 1 من 3");
  });

  it("says the score and the XP when done", () => {
    const line = challengeLine(challengeOf(3, { correct: 2, xp: 40 }), en);
    expect(line).toBe("Done: 2 of 3 right. +40\u00a0XP");
  });
});

const wordOf = (play: DailyWordGame["play"]): DailyWordGame => ({
  period,
  length: 5,
  languages: ["en"],
  words: [{ language: "en", id: 1 }],
  play,
});
const played = (
  guesses: number,
  finished: NonNullable<DailyWordGame["play"]>["finished"] = null,
) => ({
  language: "en" as const,
  wordId: 1,
  guesses: Array.from({ length: guesses }, () => ({ guess: "crane", marks: "00000" })),
  finished,
});

describe("the word's tile", () => {
  it("counts tries once it is begun, and says how it ended", () => {
    expect(wordLine(wordOf(null), en)).toBeNull();
    expect(wordLine(wordOf(played(2)), en)).toBe("2 of 6 tries used");
    const solved = { solved: true, attempts: 4, xp: 50, word: "slate" };
    expect(wordLine(wordOf(played(4, solved)), en)).toBe("Solved on try 4. +50\u00a0XP");
    const missed = { solved: false, attempts: 6, xp: 0, word: "slate" };
    expect(wordLine(wordOf(played(6, missed)), en)).toBe("You didn't get it this time.");
  });
});

describe("the way on after a game", () => {
  const open = challengeOf(1);
  const over = challengeOf(3, { correct: 2, xp: 40 });
  const found = wordOf(played(4, { solved: true, attempts: 4, xp: 50, word: "slate" }));

  it("is the other game while that one can still be played", () => {
    expect(wayOn("word", { challenge: open, word: found }, en)).toEqual({
      label: "Daily challenge",
      to: "/daily-challenge",
    });
    for (const word of [wordOf(null), wordOf(played(2))]) {
      expect(wayOn("challenge", { challenge: over, word }, ar)).toEqual({
        label: "كلمة اليوم",
        to: "/daily-word",
      });
    }
  });

  it("is Questify's quests once both are played, and when there is no other one", () => {
    const quests = { label: "Questify quests", to: "/questify-quests" };
    expect(wayOn("word", { challenge: over, word: found }, en)).toEqual(quests);
    expect(wayOn("challenge", { challenge: over, word: found }, en)).toEqual(quests);
    expect(wayOn("word", { challenge: null, word: found }, en)).toEqual(quests);
    expect(wayOn("challenge", { challenge: over, word: null }, en)).toEqual(quests);
    expect(wayOn("challenge", null, en)).toEqual(quests);
  });
});
