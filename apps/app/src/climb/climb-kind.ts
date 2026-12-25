import type { RankingRead } from "#src/climb/use-ranking.ts";

/** What the ranking's page shows: hidden by the organizer, could not be read, still on its way, nobody yet, or players. */
export type ClimbKind = "off" | "failed" | "waiting" | "empty" | "players";

/**
 * `lost`: there is no connection, so a first read has nothing to wait for. `ready`: the page knows where it last showed the
 * player, and how the event wants its ranking drawn.
 */
export function climbKind(
  { ranking, off, failed }: Pick<RankingRead, "ranking" | "off" | "failed">,
  { lost, ready }: Readonly<{ lost: boolean; ready: boolean }>,
): ClimbKind {
  if (off) return "off";
  if (ranking === null) return failed || lost ? "failed" : "waiting";
  if (ranking.rows.length === 0) return "empty";
  return ready ? "players" : "waiting";
}
