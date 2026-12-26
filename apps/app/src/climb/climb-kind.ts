import type { RankingRead } from "#src/climb/use-ranking.ts";
import type { Results } from "#src/climb/use-results.ts";

/**
 * What the ranking's page shows: hidden by the organizer, could not be read, still on its way, kept back until the results
 * are out, nobody yet, or players.
 */
export type ClimbKind = "off" | "failed" | "waiting" | "soon" | "empty" | "players";

/** What stands there while the places cannot be shown. */
const WITHOUT = { soon: "soon", unknown: "waiting", failed: "failed" } as const;

/**
 * `lost`: there is no connection, so a first read has nothing to wait for. `ready`: the page knows where it last showed the
 * player, and how the event wants its ranking drawn.
 */
export function climbKind(
  { ranking, off, failed }: Pick<RankingRead, "ranking" | "off" | "failed">,
  { lost, ready, results }: Readonly<{ lost: boolean; ready: boolean; results: Results }>,
): ClimbKind {
  if (off) return "off";
  if (results !== "shown") return WITHOUT[results];
  if (ranking === null) return failed || lost ? "failed" : "waiting";
  if (ranking.rows.length === 0) return "empty";
  return ready ? "players" : "waiting";
}
