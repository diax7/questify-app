import {
  formatNumber,
  joinList,
  type AchievementReward,
  type AchievementTier,
  type Language,
  type LevelRewards,
  type ProfileItem,
} from "@questify/shared";
import type { Translate } from "#src/i18n/words.ts";
import type { QuestifyLevel } from "#src/questify/level.ts";

/** Where a level stands for the player: passed, the one they are on, or still ahead. */
export type StoneState = "reached" | "current" | "locked";

/** One stone of the level trail. */
export type Stone = Readonly<{
  level: number;
  xpFrom: number;
  /** Null for a level that gives nothing (level 1, the start). */
  item: ProfileItem | null;
  owned: boolean;
  state: StoneState;
}>;

/** The whole curve as stones, level 1 first, each marked from the player's own level. */
export function stonesOf(rewards: LevelRewards): readonly Stone[] {
  const mine = rewards.level.number;
  return rewards.levels.map((row) => ({
    level: row.level,
    xpFrom: row.xpFrom,
    item: row.item,
    owned: row.owned,
    state: row.level < mine ? "reached" : row.level === mine ? "current" : "locked",
  }));
}

/** The nearest level ahead that gives an item, or null at the top. */
export function nextReward(
  stones: readonly Stone[],
): Readonly<{ level: number; item: ProfileItem }> | null {
  const ahead = stones.find((stone) => stone.state === "locked" && stone.item !== null);
  return ahead?.item == null ? null : { level: ahead.level, item: ahead.item };
}

/** The level card's numbers in the shape the profile's level bar reads (`levelProgress`). */
export const levelOfRewards = (rewards: LevelRewards): QuestifyLevel => ({
  xp: rewards.level.xp,
  level: rewards.level.number,
  levelFrom: rewards.level.levelFrom,
  nextLevelAt: rewards.level.nextLevelAt,
  title: rewards.level.title,
});

/** Where the player stands to a post, in words: past it, at it, or how far it still is. */
function standing(t: Translate, language: Language, { state, xpFrom }: Stone, xp: number): string {
  if (state === "locked")
    return t("me.toGo", { xp: formatNumber(Math.max(0, xpFrom - xp), language) });
  return state === "current" ? t("mapsView.here") : t("me.reached");
}

/**
 * What a post is called, in the order it is seen: its level, what that gives, and where the player stands to it. Level 1
 * is where everybody starts.
 */
export function stoneLabel(t: Translate, language: Language, stone: Stone, xp: number): string {
  const { level, item } = stone;
  if (level === 1 && item === null) return t("journey.stoneStart", { level });
  const name = t("level.number", { level });
  const where = standing(t, language, stone, xp);
  return joinList(item === null ? [name, where] : [name, item.name[language], where], language);
}

const REACH_KEY = {
  bronze: "journey.reach.bronze",
  silver: "journey.reach.silver",
  gold: "journey.reach.gold",
} as const satisfies Record<AchievementTier, string>;

/** "Reach gold in Wanderer": what the player does to unlock the item. */
export const reachLine = (t: Translate, language: Language, reward: AchievementReward): string =>
  t(REACH_KEY[reward.tier], { name: reward.name[language] });
