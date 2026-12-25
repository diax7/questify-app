import {
  eventStreakSchema,
  streakBonusSchema,
  type EventStreak,
  type StreakBonus,
} from "@questify/shared";
import type { Translate } from "#src/i18n/words.ts";

/** Home's event streak, or null for none (the streak is off), anything not well formed, or an older API. */
export function eventStreakOf(value: unknown): EventStreak | null {
  const parsed = eventStreakSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** A completion answer's streak bonus, or null for none, anything not well formed, or an older API. */
export function streakBonusPaidOf(value: unknown): StreakBonus | null {
  const parsed = streakBonusSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** The success card's line: "Streak day 3! +25". */
export function streakBonusLine(t: Translate, paid: StreakBonus): string {
  return t("streak.bonusPaid", { days: paid.days, points: paid.points });
}

/** The history row's label: "Streak bonus, day 3". */
export const streakHistoryLabel = (t: Translate, days: number): string =>
  t("history.streak", { days });
