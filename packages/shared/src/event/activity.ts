import { z } from "zod";

/** The kind of a line for an answer the event's team has not reviewed yet: no points have moved. */
export const PENDING_KIND = "pending";

const title = z.object({ ar: z.string(), en: z.string() });

/**
 * One line of a player's record in an event (FR-410): `GET /v1/events/{id}/activity`. `title` names what the line is
 * about, for every kind; null when it has no name (a welcome, a manual award). Answers that wait for review stand first
 * on the first page, with `kind: "pending"`, both changes 0 and in `points` what they pay when they are approved.
 */
export const activityEntrySchema = z.object({
  id: z.string().min(1),
  at: z.string(),
  kind: z.string(),
  scoreDelta: z.number(),
  balanceDelta: z.number(),
  title: title.nullable(),
  /** What a waiting answer will pay; absent on every other line. */
  points: z.number().int().nonnegative().optional(),
  /** The prize of a reservation, its return, its hand-over or a purchase, else null; absent from an older API. */
  rewardId: z.string().nullable().optional(),
  multiplier: z.number().nullable(),
  bonusSlots: z.number().nullable(),
  streakDays: z.number().nullable(),
});
export type ActivityLine = z.infer<typeof activityEntrySchema>;

export const activityPageSchema = z.object({
  entries: z.array(activityEntrySchema),
  nextCursor: z.string().nullable(),
});
export type ActivityPage = z.infer<typeof activityPageSchema>;
