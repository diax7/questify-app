import {
  DEFAULT_TERMS,
  MESSAGES,
  NO_OVERRIDES,
  createTranslator,
  type Language,
} from "@questify/shared";
import { describe, expect, it } from "vitest";
import { withWords } from "#src/i18n/words.ts";
import {
  eventStreakOf,
  streakBonusLine,
  streakBonusPaidOf,
  streakHistoryLabel,
} from "#src/streaks/event-streak.ts";

const translate = createTranslator(MESSAGES, NO_OVERRIDES);
const tIn = (language: Language) =>
  withWords((key, params) => translate(key, language, params), DEFAULT_TERMS, language);

describe("the readers", () => {
  it("reads Home's streak and nothing from a missing or malformed one", () => {
    const streak = { days: 3, playedToday: true, closedToday: false, bonusPoints: 25 };
    expect(eventStreakOf(streak)).toEqual(streak);
    expect(eventStreakOf(null)).toBeNull();
    expect(eventStreakOf(undefined)).toBeNull();
    expect(eventStreakOf({ ...streak, days: "3" })).toBeNull();
    expect(eventStreakOf({ ...streak, bonusPoints: 0 })).toBeNull();
    expect(eventStreakOf({ days: 3 })).toBeNull();
  });

  it("reads a completion's streak bonus and nothing from a missing or malformed one", () => {
    expect(streakBonusPaidOf({ points: 25, days: 3 })).toEqual({ points: 25, days: 3 });
    expect(streakBonusPaidOf(null)).toBeNull();
    expect(streakBonusPaidOf(undefined)).toBeNull();
    expect(streakBonusPaidOf({ points: 25, days: 1 })).toBeNull();
    expect(streakBonusPaidOf({ points: "25", days: 3 })).toBeNull();
  });
});

describe("the success and history lines", () => {
  it("says the streak day and the points", () => {
    expect(streakBonusLine(tIn("en"), { points: 25, days: 3 })).toBe("Streak day 3! +25");
    expect(streakBonusLine(tIn("ar"), { points: 1250, days: 12 })).toBe(
      "اليوم 12 من السلسلة! ‎+1,250",
    );
    expect(streakHistoryLabel(tIn("en"), 4)).toBe("Streak bonus, day 4");
    expect(streakHistoryLabel(tIn("ar"), 4)).toBe("مكافأة السلسلة، اليوم 4");
  });
});
