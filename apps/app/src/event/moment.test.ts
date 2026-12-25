import { describe, expect, it } from "vitest";
import { momentOf, poseFor, wayFrom } from "#src/event/moment.ts";

const next = {
  questId: "q",
  title: { ar: "أ", en: "A" },
  points: 10,
  type: "scan_qr",
  placeName: null,
  minutes: null,
} as const;
const at = (statusNow: string, upNext: typeof next | null = next, rehearsal = false) => ({
  event: { statusNow, rehearsal },
  upNext,
  rankingOn: true,
  shopWindow: null,
});
const shown = { blocks: ["upNext"], tabs: ["index", "quests"] } as const;
const standing = { questsDone: 2, questsTotal: 5 };
const closed = { agenda: false, rewards: false, ranking: false, recap: false };

describe("the moment Home shows", () => {
  it("waits at the gate before the event and says goodbye after it", () => {
    expect(momentOf(at("scheduled"), standing, shown)).toBe("before");
    expect(momentOf(at("ended"), standing, shown)).toBe("over");
    expect(momentOf(at("archived"), standing, shown)).toBe("over");
  });

  it("puts the next quest forward only when the organizer shows it and Quests is open", () => {
    expect(momentOf(at("live"), standing, shown)).toBe("quest");
    expect(momentOf(at("live"), standing, { ...shown, blocks: [] })).toBe("browse");
    expect(momentOf(at("live"), standing, { ...shown, tabs: ["index"] })).toBe("between");
  });

  it("is the running event for the team that rehearses it, whatever its state (ADR-159)", () => {
    for (const statusNow of ["draft", "scheduled", "live"])
      expect(momentOf(at(statusNow, next, true), standing, shown)).toBe("quest");
    const all = { questsDone: 5, questsTotal: 5 };
    expect(momentOf(at("draft", null, true), all, shown)).toBe("all");
  });

  it("tells a finished trail from a pause", () => {
    expect(momentOf(at("live", null), { questsDone: 5, questsTotal: 5 }, shown)).toBe("all");
    expect(momentOf(at("live", null), standing, shown)).toBe("between");
    expect(momentOf(at("live", null), { questsDone: 0, questsTotal: 0 }, shown)).toBe("between");
  });
});

describe("the one way forward", () => {
  it("always leads somewhere, even with every feature off", () => {
    const moments = ["before", "quest", "browse", "all", "between", "over"] as const;
    expect(moments.map((moment) => wayFrom(moment, closed))).toEqual([
      "info",
      "quest",
      "quests",
      "history",
      "history",
      "history",
    ]);
  });

  it("prefers what a player can use now", () => {
    const open = { agenda: true, rewards: true, ranking: true, recap: true };
    expect(wayFrom("before", open)).toBe("agenda");
    expect(wayFrom("all", open)).toBe("rewards");
    expect(wayFrom("all", { ...open, rewards: false })).toBe("ranking");
    expect(wayFrom("over", open)).toBe("recap");
  });
});

it("greets a player who has not started, then walks with them", () => {
  expect(poseFor("quest", 0)).toBe("wave");
  expect(poseFor("quest", 1)).toBe("lantern");
  expect(poseFor("over", 0)).toBe("leave");
});
