import { z } from "zod";

/** Public to the event team only. The API projects changes field by field from the private audit. */
export const HISTORY_FIELDS = [
  "points",
  "repeatCap",
  "visible",
  "completionBonus",
  "hidden",
  "price",
  "stock",
  "stockTotal",
  "perPlayerLimit",
  "titleAr",
  "titleEn",
  "nameAr",
  "nameEn",
] as const;

const value = z.string().or(z.number()).or(z.boolean()).nullable();
const entry = z.strictObject({
  id: z.string(),
  at: z.iso.datetime(),
  action: z.string(),
  actor: z.enum(["staff", "support"]),
  email: z.string().nullable(),
  reference: z.string().nullable().optional(),
  name: z.strictObject({ ar: z.string().nullable(), en: z.string().nullable() }),
  changes: z.array(z.strictObject({ field: z.enum(HISTORY_FIELDS), before: value, after: value })),
});

export const eventHistorySchema = z.strictObject({
  entries: z.array(entry),
  nextCursor: z.string().nullable(),
});
export type EventHistoryEntry = z.infer<typeof entry>;
export type EventHistoryPage = z.infer<typeof eventHistorySchema>;
