import { z } from "zod";

/** Achievement tiers, lowest first (FR-707). */
export const ACHIEVEMENT_TIERS = ["bronze", "silver", "gold"] as const;
export const achievementTierSchema = z.enum(ACHIEVEMENT_TIERS);
export type AchievementTier = z.infer<typeof achievementTierSchema>;

const bilingual = z.object({ ar: z.string(), en: z.string() });

/** A tier and the count it takes (the catalog's own numbers, the same for everyone). */
export const achievementTargetSchema = z.object({
  tier: achievementTierSchema,
  target: z.number().int().positive(),
});
export type AchievementTarget = z.infer<typeof achievementTargetSchema>;

/**
 * One of the caller's achievements: `tier` null is the silhouette (FR-708); `next` null once gold is earned; `tiers` the
 * counts of all three, lowest first (absent from an older server).
 */
export const achievementSchema = z.object({
  id: z.string().min(1).max(64),
  name: bilingual,
  visualKey: z.string().min(1).max(40),
  tier: achievementTierSchema.nullable(),
  progress: z.number().int().nonnegative(),
  next: achievementTargetSchema.nullable(),
  tiers: z.array(achievementTargetSchema).optional(),
});
export type Achievement = z.infer<typeof achievementSchema>;
export const achievementsSchema = z.object({ achievements: z.array(achievementSchema) });

/** Another player's achievement: the tier only, never progress. */
export const publicAchievementSchema = z.object({
  id: z.string().min(1).max(64),
  tier: achievementTierSchema.nullable(),
});
