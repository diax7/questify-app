import { z } from "zod";

/**
 * What the link to an earlier contact of a player's account opens (ADR-859): the kind of contact, and the contact itself
 * masked. `taken` when another account uses that contact now; `done`, without the contact, once the link was used.
 */
export const accountBackSchema = z.strictObject({
  state: z.enum(["open", "taken", "done"]),
  channel: z.enum(["phone", "email"]),
  contact: z.string().nullable(),
});
export type AccountBack = z.infer<typeof accountBackSchema>;
