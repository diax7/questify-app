import {
  ACHIEVEMENT_TIERS,
  type Achievement,
  type AchievementTarget,
  type AchievementTier,
  type QuestifySync,
} from "@questify/shared";

/** One of the three medals of an achievement, and how much of the way to it is done. */
export type Step = Readonly<{
  tier: AchievementTier;
  target: number;
  /** From 0 to 1: the way from the medal before it. */
  filled: number;
  reached: boolean;
}>;

/** The counts of all three medals; an older server names only the next one. */
const targetsOf = ({
  tiers,
  next,
}: Pick<Achievement, "tiers" | "next">): readonly AchievementTarget[] =>
  tiers !== undefined && tiers.length > 0 ? tiers : next === null ? [] : [next];

/**
 * The way through the medals, each stretch filled by the count itself. A medal the player holds is reached whatever the
 * count says: the server gave it, and a count can fall.
 */
export function stepsOf(
  achievement: Pick<Achievement, "tiers" | "next" | "tier" | "progress">,
): readonly Step[] {
  const targets = targetsOf(achievement);
  const held = targets.findIndex(({ tier }) => tier === achievement.tier);
  return targets.map(({ tier, target }, index) => {
    const before = targets[index - 1]?.target ?? 0;
    const reached = index <= held;
    const way = (achievement.progress - before) / Math.max(1, target - before);
    return { tier, target, reached, filled: reached ? 1 : Math.min(1, Math.max(0, way)) };
  });
}

/** What the number under a badge counts to: the next medal, or the last one once it is won. */
export function goalOf(achievement: Pick<Achievement, "tiers" | "next" | "progress">): number {
  const last = targetsOf(achievement).at(-1)?.target ?? achievement.progress;
  return Math.max(1, achievement.next?.target ?? last);
}

/** Medals by the achievement they belong to. */
export type Medals = Readonly<Record<string, AchievementTier>>;

type Held = Pick<Achievement, "id" | "tier">;

const height = (tier: AchievementTier | null | undefined): number =>
  tier == null ? -1 : ACHIEVEMENT_TIERS.indexOf(tier);

export const medalsOf = (achievements: readonly Held[]): Medals =>
  Object.fromEntries(achievements.flatMap(({ id, tier }) => (tier === null ? [] : [[id, tier]])));

/** They hold a higher medal than the one they have seen on this badge. */
export const isNewMedal = ({ id, tier }: Held, seen: Medals): boolean =>
  height(tier) > height(seen[id]);

/** The medals as they were before a sync wrote these: a jump writes every one that was passed. */
export const medalsBefore = (
  achievements: readonly Held[],
  written: QuestifySync["achievements"],
): Medals =>
  medalsOf(
    achievements.map(({ id, tier }) => {
      const lowest = ACHIEVEMENT_TIERS.findIndex((one) =>
        written.some((medal) => medal.id === id && medal.tier === one),
      );
      return { id, tier: lowest === -1 ? tier : (ACHIEVEMENT_TIERS[lowest - 1] ?? null) };
    }),
  );
