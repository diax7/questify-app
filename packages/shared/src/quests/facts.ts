import { z } from "zod";

/**
 * A quest's four optional facts (ruling R29; FR-221, FR-222): where it is in words, how many minutes it takes, how hard it is, and
 * one tip. The organizer gives them; the database holds the same limits (migration 0216).
 */
export const QUEST_DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type QuestDifficulty = (typeof QUEST_DIFFICULTIES)[number];

/** The longest place and tip in characters, and the fewest and most minutes. */
export const QUEST_FACT_LIMITS = {
  placeName: 60,
  tip: 200,
  minutes: { min: 1, max: 240 },
} as const;

const words = z.object({ ar: z.string().nullable(), en: z.string().nullable() });
const placeName = words.nullable().catch(null);
const minutes = z.number().int().positive().nullable().catch(null);

/**
 * The facts as the quest list and the builder's quest carry them. Each is null when the organizer gave none, and all are null while
 * the quest is locked for this player; one that is missing, or that this version does not know, reads as null and never
 * breaks the quest. `placeName` is the place in words: a quest's `place` is its pin on the map.
 */
export const questFactsSchema = z.object({
  placeName,
  minutes,
  difficulty: z.enum(QUEST_DIFFICULTIES).nullable().catch(null),
  tip: words.nullable().catch(null),
});
export type QuestFacts = z.infer<typeof questFactsSchema>;

/** The two facts that stand beside a title: on Home's next quest and in the public list of quests. */
export const questPlaceAndTimeSchema = z.object({ placeName, minutes });
export type QuestPlaceAndTime = z.infer<typeof questPlaceAndTimeSchema>;
