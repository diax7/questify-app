import { describe, expect, it } from "vitest";
import type { Boost } from "#src/lib/boosts.ts";
import type { CheersReading } from "#src/lib/cheers.ts";
import type { RoomQuest } from "#src/lib/room.ts";
import { runningNow } from "#src/lib/running.ts";

const NOW = Date.parse("2030-01-01T18:00:00Z");
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();
const boost = (id: string, from: number, to: number) =>
  ({ id, startsAt: at(from), endsAt: at(to) }) as Boost;
const quest = (id: string, first: RoomQuest["first"], closesAt: string | null) =>
  ({ quest: { id, closesAt }, first }) as RoomQuest;
const cheers = (endsAt: string | null): CheersReading => ({
  enabled: true,
  switchOn: true,
  platformOn: true,
  endsAt,
});
const NONE = { boosts: [], quests: [], cheers: null };
const keys = (parts: Partial<Parameters<typeof runningNow>[0]>) =>
  runningNow({ ...NONE, ...parts }, NOW).map(({ key }) => key);

describe("what runs right now", () => {
  it("is nothing when nothing runs, or nothing could be read", () => {
    expect(keys({})).toEqual([]);
    expect(keys({ cheers: cheers(null) })).toEqual([]);
  });

  it("puts what ends next first, whatever it is", () => {
    expect(
      keys({
        boosts: [boost("double", -10, 45)],
        quests: [quest("flash", "end", at(60)), quest("poll", "close", at(5))],
        cheers: cheers(at(20)),
      }),
    ).toEqual(["poll", "cheers", "double", "flash"]);
  });

  it("leaves out what has not started and what is over", () => {
    expect(keys({ boosts: [boost("later", 5, 45), boost("over", -45, -5)] })).toEqual([]);
    expect(keys({ cheers: cheers(at(-1)) })).toEqual([]);
  });

  it("knows a closed poll and a flash quest that waits by the step their row offers", () => {
    expect(
      keys({ quests: [quest("closed", null, at(-1)), quest("waits", "launch", null)] }),
    ).toEqual([]);
  });
});
