import { boostStateOf, type Boost } from "#src/lib/boosts.ts";
import { runsUntil, type CheersReading } from "#src/lib/cheers.ts";
import type { RoomQuest } from "#src/lib/room.ts";

/** Something that runs in the event right now and ends by itself. */
export type Running = Readonly<{ key: string; endsAt: string }> &
  (
    | Readonly<{ kind: "boost"; boost: Boost }>
    /** A flash quest or a live poll, and the step that ends it. */
    | Readonly<{ kind: "quest"; one: RoomQuest; action: "end" | "close" }>
    | Readonly<{ kind: "cheers" }>
  );

/** The room offers to end exactly what runs: a closed poll and a flash quest that is over, or switched off, have no such step. */
const questsNow = (quests: readonly RoomQuest[]): readonly Running[] =>
  quests.flatMap((one) => {
    const { first, quest } = one;
    return (first === "end" || first === "close") && quest.closesAt !== null
      ? [{ kind: "quest", key: quest.id, endsAt: quest.closesAt, one, action: first }]
      : [];
  });

function cheersNow(cheers: CheersReading | null, now: number): readonly Running[] {
  const endsAt = cheers === null ? null : runsUntil(cheers, now);
  return endsAt === null ? [] : [{ kind: "cheers", key: "cheers", endsAt }];
}

/** Double points, flash quests, open polls and a cheers moment, while they run: what ends next comes first. */
export const runningNow = (
  {
    boosts,
    quests,
    cheers,
  }: Readonly<{
    boosts: readonly Boost[];
    quests: readonly RoomQuest[];
    /** Null when it could not be read. */
    cheers: CheersReading | null;
  }>,
  now: number,
): readonly Running[] =>
  [
    ...boosts
      .filter((boost) => boostStateOf(boost, now) === "running")
      .map((boost): Running => ({ kind: "boost", key: boost.id, endsAt: boost.endsAt, boost })),
    ...questsNow(quests),
    ...cheersNow(cheers, now),
  ].toSorted((one, other) => Date.parse(one.endsAt) - Date.parse(other.endsAt));
