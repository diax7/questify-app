import { isRecord } from "#src/lib/is-record.ts";

/** What new points for a quest would do, from `GET …/quests/{id}/impact` (T-604, FR-413). */
export type PointsImpact = Readonly<{
  /** Whether what was earned already can be brought to the new points. */
  eligible: boolean;
  completions: number;
  players: number;
  raise: number;
  lower: number;
  clamped: number;
  prizesHanded: number;
}>;

const NUMBERS = [
  "completions",
  "players",
  "raise",
  "lower",
  "clamped",
  "prizesHanded",
] as const satisfies readonly (keyof PointsImpact)[];

/** The answer about new points; undefined for anything else. */
export function pointsImpactOf(body: unknown): PointsImpact | undefined {
  const reads =
    isRecord(body) &&
    typeof body["eligible"] === "boolean" &&
    NUMBERS.every((key) => typeof body[key] === "number");
  return reads ? (body as PointsImpact) : undefined;
}
