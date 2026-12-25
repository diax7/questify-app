import { z } from "zod";

/**
 * What `GET /v1/events/{id}/quests` says since the first apps were out (ADR-845, ruling R7); the rest of its answer is
 * left alone. The server chooses the next quest, for Home and for the trail alike: the quest the organizer pinned, else
 * the open flash quest that ends first, else the first open one in the trail's order, and never one whose answer waits
 * for review.
 */
export const questsNextSchema = z.object({
  /** When the event itself begins and ends, null without a time; absent from an older API. */
  event: z
    .object({
      startsAt: z.iso.datetime().nullable().optional(),
      endsAt: z.iso.datetime().nullable().optional(),
    })
    .optional(),
  /** The next quest's id, or null when nothing is open for this player now. */
  upNextId: z.string().nullable(),
  categories: z.array(
    z.object({
      quests: z.array(
        z.object({
          id: z.string(),
          /** This player's answers to it that wait for the event's team. */
          waiting: z.number().int().nonnegative(),
          /**
           * What they pay when they are approved, with the boost that ran when they were sent; null while none waits,
           * absent from an older API.
           */
          waitingPoints: z.number().int().nonnegative().nullable().optional(),
          /** A vote the organizer opens live on the big screen (ADR-220): the same for every player. */
          livePoll: z.boolean().optional(),
          /** A step the team skipped: its stage is done without it. Absent from an older API. */
          skipped: z.boolean().optional(),
        }),
      ),
    }),
  ),
});
export type QuestsNext = z.infer<typeof questsNextSchema>;
