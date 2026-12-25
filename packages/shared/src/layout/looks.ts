import { z } from "zod";
import type { ConfigIssue, Validation } from "#src/config/validate";

/**
 * How an event draws its ranking, its Quests tab and its Rewards shop (T-611, FR-1832, FR-1833), and how much of the
 * celebration plays. They are display choices, stored in `event.config.layout.looks` beside the arrangement and the Home
 * content (ADR-391, ADR-395, ADR-396). A look changes how the same data is drawn; it never turns a feature on (the
 * event's switches win) and never changes a point.
 */

export const RANKING_LAYOUTS = ["list", "podium"] as const;
export type RankingLayout = (typeof RANKING_LAYOUTS)[number];

/** `rank_only` sends the place and the player, never a score (the server leaves the scores out of the answer). */
export const RANKING_SCORES = ["shown", "rank_only"] as const;
export type RankingScores = (typeof RANKING_SCORES)[number];

/** The Quests tab and the Rewards shop: stacked cards, or two cards a row. */
export const CARD_LAYOUTS = ["list", "grid"] as const;
export type CardLayout = (typeof CARD_LAYOUTS)[number];

/**
 * How much of Questify's one celebration plays when a quest is done, a prize is won or the event ends: `calm` is the seal
 * and its light, `classic` adds the sparks, and `festive` adds the horn, the confetti and the fennec. It is never another
 * picture or another meaning, and reduced motion shows the still result whatever is chosen.
 */
export const CELEBRATIONS = ["calm", "classic", "festive"] as const;
export type Celebration = (typeof CELEBRATIONS)[number];

export type EventLooks = Readonly<{
  ranking: Readonly<{ layout: RankingLayout; scores: RankingScores }>;
  quests: CardLayout;
  shop: CardLayout;
  celebration: Celebration;
}>;

/**
 * An event with none stored is drawn as every event was before looks existed. Only its shop is not: its prizes stand on
 * shelves now, and there two stand beside each other as soon as a section has enough of them.
 */
export const DEFAULT_LOOKS: EventLooks = {
  ranking: { layout: "list", scores: "shown" },
  quests: "list",
  shop: "grid",
  celebration: "classic",
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The allowed value a stored one names, or the fallback for a value this build does not know (a newer server, F-282). */
function known<T extends string>(stored: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.find((candidate) => candidate === stored) ?? fallback;
}

/** A missing value is the old behaviour (scores shown); a value that is there but not understood hides them. */
const scoresOf = (stored: unknown): RankingScores =>
  stored === undefined || stored === "shown" ? "shown" : "rank_only";

/** The ranking look: a missing entry is the default, an entry that is not an object is "rank only" like a bad scores value. */
function readRanking(stored: unknown): EventLooks["ranking"] {
  if (stored === undefined) {
    return DEFAULT_LOOKS.ranking;
  }
  if (!isRecord(stored)) {
    return { layout: DEFAULT_LOOKS.ranking.layout, scores: "rank_only" };
  }
  return {
    layout: known(stored["layout"], RANKING_LAYOUTS, DEFAULT_LOOKS.ranking.layout),
    scores: scoresOf(stored["scores"]),
  };
}

/**
 * Reads the looks an event stored, whatever they hold. A missing look is the default; an unknown layout is the default
 * layout; a scores value, or a ranking entry, that is present but not understood is "rank only", the side that gives
 * nothing away.
 */
export function readLooks(stored: unknown): EventLooks {
  const source = isRecord(stored) ? stored : {};
  return {
    ranking: readRanking(source["ranking"]),
    quests: known(source["quests"], CARD_LAYOUTS, DEFAULT_LOOKS.quests),
    shop: known(source["shop"], CARD_LAYOUTS, DEFAULT_LOOKS.shop),
    celebration: known(source["celebration"], CELEBRATIONS, DEFAULT_LOOKS.celebration),
  };
}

const request = z.strictObject({
  ranking: z.strictObject({ layout: z.enum(RANKING_LAYOUTS), scores: z.enum(RANKING_SCORES) }),
  quests: z.enum(CARD_LAYOUTS),
  shop: z.enum(CARD_LAYOUTS),
  // Newer than the rest: a dashboard page that was open before the release does not send it.
  celebration: z.enum(CELEBRATIONS).default(DEFAULT_LOOKS.celebration),
});

/**
 * Checks the looks an organizer saves: every choice named, each one of the allowed values, nothing else. Only the
 * celebration may be missing, which is the classic one.
 */
export function checkLooks(input: unknown): Validation<EventLooks> {
  const parsed = request.safeParse(input);
  if (parsed.success) {
    return { ok: true, value: parsed.data };
  }
  const issues: ConfigIssue[] = parsed.error.issues.map((issue) => ({
    path: ["looks", ...issue.path.map(String)].join("."),
    message: issue.message,
  }));
  return { ok: false, issues };
}

/** Whether two sets of looks draw the same. */
export const sameLooks = (a: EventLooks, b: EventLooks): boolean =>
  a.ranking.layout === b.ranking.layout &&
  a.ranking.scores === b.ranking.scores &&
  a.quests === b.quests &&
  a.shop === b.shop &&
  a.celebration === b.celebration;

/** Whether the ranking shows no scores: anything but an explicit "shown" counts as hiding them. */
export const scoresHidden = (looks: EventLooks): boolean => looks.ranking.scores !== "shown";
