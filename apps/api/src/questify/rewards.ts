import { levelRewardsSchema, type LevelRewards } from "@questify/shared";
import type { PoolClient } from "pg";
import { unauthenticated } from "#src/auth/http-errors";
import { withTiers, type TierTargets } from "#src/questify/tiers";

/**
 * The caller's level, every level's item and the achievement items with their three targets (T-404c, ADR-767, ADR-845).
 * The door binds to the caller and refuses anyone who is not an active player (PI401, 401). The answer is the copy the
 * shared schema parsed, so a field added to the door never reaches a phone by accident.
 */
export async function readLevelRewards(client: PoolClient): Promise<LevelRewards> {
  try {
    const { rows } = await client.query<{ r: unknown; tiers: TierTargets | null }>(
      "SELECT own_level_rewards() AS r, achievement_tiers() AS tiers",
    );
    const rewards = levelRewardsSchema.parse(rows[0]?.r);
    return { ...rewards, achievements: withTiers(rewards.achievements, rows[0]?.tiers) };
  } catch (error) {
    if ((error as { code?: string }).code === "PI401") {
      throw unauthenticated();
    }
    throw error;
  }
}
