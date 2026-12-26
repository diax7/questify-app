import { z } from "zod";
import { itemSchema } from "#src/players/items";
import { presentedBySchema } from "#src/sponsors/sponsors";

const bilingual = z.object({ ar: z.string(), en: z.string() });

/** A souvenir on the recap: the item as everyone sees it, and the sponsor the organizer tagged it to (T-507c). */
const recapSouvenirSchema = itemSchema.extend({ presentedBy: presentedBySchema.nullable() });
const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/**
 * The recap's rank (ADR-339, the passport's rule ADR-276): `final` with the place once results are revealed,
 * `pending` until then, `unranked` when the member has no place.
 */
export const recapRankSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("final"), value: z.number().int().positive() }),
  z.object({ state: z.literal("pending"), value: z.null() }),
  z.object({ state: z.literal("unranked"), value: z.null() }),
]);
export type RecapRank = z.infer<typeof recapRankSchema>;

/**
 * `GET /v1/events/{id}/recap` (T-410, FR-752): only what the player already sees, and what everybody did together. No
 * username, character, score, balance, player count, join code, link or id other than the event's own. The app shows up
 * to 3 souvenirs and "+N".
 */
export const eventRecapSchema = z.object({
  event: z.object({ id: z.uuid(), name: bilingual, date: localDate, city: bilingual.nullable() }),
  rank: recapRankSchema,
  /** Distinct quests completed at least once, removals excluded; 0 shows "Thanks for joining". */
  questsDone: z.number().int().nonnegative(),
  /** The souvenirs this event gave the player, in earned order; empty leaves that part out. */
  souvenirs: z.array(recapSouvenirSchema),
  /**
   * How many quests everybody finished together, each player's first time counted once, for the winners' scene; left out
   * until the winners are known, and by an API from before 0266.
   */
  together: z.number().int().nonnegative().optional(),
});
export type EventRecap = z.infer<typeof eventRecapSchema>;
