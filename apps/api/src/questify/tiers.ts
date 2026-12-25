import type { AchievementTarget } from "@questify/shared";

/** What `achievement_tiers()` answers: the three counts of every achievement in the catalog, lowest tier first. */
export type TierTargets = Readonly<Record<string, AchievementTarget[]>>;

/** Each achievement with its three counts (FR-708); one the catalog does not know goes out without them. */
export function withTiers<T extends { id: string }>(
  list: readonly T[],
  targets: TierTargets | null | undefined,
): (T & { tiers?: AchievementTarget[] })[] {
  return list.map((one) => {
    const tiers = targets?.[one.id];
    return tiers === undefined ? one : { ...one, tiers };
  });
}
