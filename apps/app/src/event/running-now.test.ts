import type { MemberSession } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  flashEnd,
  knowsAll,
  lastMinutes,
  nextOpening,
  paysTwice,
  runningNow,
  secondsCount,
} from "#src/event/running-now.ts";
import { aList, aQuest, aStage } from "#src/testing/quests.ts";

const NOW = Date.parse("2027-03-04T12:00:00Z");
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();
const NOBODY = { polls: [] };

const aSession = (id: string, fields: Partial<MemberSession> = {}): MemberSession =>
  ({
    id,
    kind: "talk",
    title: { ar: id, en: id },
    place: { ar: "المسرح", en: "Stage" },
    startsAt: at(-10),
    endsAt: at(40),
    registered: false,
    ...fields,
  }) as MemberSession;

const flash = (id: string, minutes: number, fields = {}) =>
  aQuest(id, { type: "quiz", flash: { closesAt: at(minutes) }, ...fields });

/** The kinds of what runs in an event of this state, for a player whose one quest is in that state. */
const during = (statusNow: string, state = "open") => {
  const boost = { multiplier: 2, endsAt: at(9) };
  const list = aList(aStage("gate", [flash("race", 30, { state })], { boost }));
  const quests = { ...list, event: { ...list.event, statusNow } };
  return runningNow({ live: NOBODY, quests, sessions: [] }, NOW).map((row) => row.kind);
};

describe("what runs now", () => {
  it("shows a flash quest and a live poll together, the first to end first (FR-806)", () => {
    const quests = aList(aStage("gate", [flash("race", 30), aQuest("vote", { type: "vote" })]));
    const rows = runningNow(
      { live: { polls: [{ questId: "vote", closesAt: at(5) }] }, quests, sessions: [] },
      NOW,
    );
    expect(rows).toEqual([
      { kind: "poll", id: "vote", title: { ar: null, en: "vote" }, endsAt: at(5) },
      { kind: "flash", id: "race", title: { ar: null, en: "race" }, type: "quiz", endsAt: at(30) },
    ]);
  });

  it("drops a flash quest and a poll the moment they end", () => {
    const quests = aList(aStage("gate", [flash("race", 1)]));
    const live = { polls: [{ questId: "vote", closesAt: at(1) }] };
    const sources = { live, quests, sessions: [] };
    expect(runningNow(sources, NOW)).toHaveLength(2);
    expect(runningNow(sources, NOW + 60_000)).toEqual([]);
  });

  it("leaves out what this player has done or cannot do", () => {
    const quests = aList(
      aStage("gate", [
        flash("done", 30, { state: "done" }),
        flash("locked", 30, { state: "locked" }),
        aQuest("voted", { type: "vote", state: "done" }),
      ]),
    );
    const live = { polls: [{ questId: "voted", closesAt: at(5) }] };
    expect(runningNow({ live, quests, sessions: [] }, NOW)).toEqual([]);
  });

  it("offers nothing whose answer is still being checked: neither the quest nor its double points", () => {
    const quests = aList(
      aStage("gate", [flash("sent", 30, { waiting: 1 })], {
        boost: { multiplier: 2, endsAt: at(20) },
      }),
    );
    expect(runningNow({ live: NOBODY, quests, sessions: [] }, NOW)).toEqual([]);
  });

  it("does not name the next quest a second time", () => {
    const quests = aList(aStage("gate", [flash("race", 30), flash("hunt", 40)]));
    const rows = runningNow({ live: NOBODY, quests, sessions: [] }, NOW, "race");
    expect(rows.map((row) => row.id)).toEqual(["hunt"]);
  });

  it("shows double points only for a stage that still has a quest to do", () => {
    const boost = { multiplier: 2, endsAt: at(20) };
    const quests = aList(
      aStage("souk", [aQuest("a")], { boost }),
      aStage("gate", [aQuest("b", { state: "done" })], { boost }),
      // A server that names it on the quests alone.
      aStage("tents", [aQuest("c", { boost })]),
    );
    const rows = runningNow({ live: NOBODY, quests, sessions: [] }, NOW);
    expect(rows.map((row) => [row.kind, row.id])).toEqual([
      ["boost", "souk"],
      ["boost", "tents"],
    ]);
  });

  it("shows sessions that have begun and not ended, the player's own first, two at most", () => {
    const sessions = [
      aSession("later", { startsAt: at(5) }),
      aSession("over", { startsAt: at(-90), endsAt: at(-1) }),
      aSession("a"),
      aSession("b"),
      aSession("mine", { registered: true }),
    ];
    const rows = runningNow({ live: NOBODY, quests: null, sessions }, NOW);
    expect(rows.map((row) => row.id)).toEqual(["mine", "a"]);
    expect(rows[0]).toMatchObject({ kind: "session", about: "talk", place: { en: "Stage" } });
  });

  it("says nothing of quests before the event and after it", () => {
    expect(during("scheduled", "not_live")).toEqual([]);
    for (const statusNow of ["ended", "archived"]) expect(during(statusNow)).toEqual([]);
  });

  it("runs for the team that rehearses: only its quests are open before the start (ADR-159)", () => {
    for (const statusNow of ["draft", "scheduled"])
      expect(during(statusNow)).toEqual(["boost", "flash"]);
  });

  it("names a poll that is not in the player's list by what it is", () => {
    const live = { polls: [{ questId: "elsewhere", closesAt: at(5) }] };
    expect(runningNow({ live, quests: null, sessions: [] }, NOW)).toEqual([
      { kind: "poll", id: "elsewhere", title: null, endsAt: at(5) },
    ]);
  });
});

describe("the quests behind it", () => {
  const boost = { multiplier: 2, endsAt: at(20) };
  const list = aList(
    aStage("gate", [flash("race", 30), aQuest("vote", { type: "vote" })]),
    aStage("souk", [aQuest("a")], { boost }),
  );
  const live = (polls: string[], quick: string[], doubled: string[]) =>
    ({
      polls: polls.map((questId) => ({ questId, closesAt: at(5) })),
      flash: quick.map((questId) => ({ questId, closesAt: at(5) })),
      boosts: doubled.map((categoryId) => ({ boostId: categoryId, categoryId, endsAt: at(5) })),
    }) as never;

  it("asks for the list again when something began that it does not hold", () => {
    expect(knowsAll(list, live(["vote"], ["race"], ["souk"]))).toBe(true);
    expect(knowsAll(list, live([], [], []))).toBe(true);
    expect(knowsAll(list, live(["new"], [], []))).toBe(false);
    // In the list, but from before it became a flash quest or paid double.
    expect(knowsAll(list, live([], ["vote"], []))).toBe(false);
    expect(knowsAll(list, live([], [], ["gate"]))).toBe(false);
  });

  it("says until when an open flash quest runs, and nothing for any other quest", () => {
    expect(flashEnd(list, "race")).toBe(at(30));
    expect(flashEnd(list, "vote")).toBeNull();
    expect(flashEnd(list, "elsewhere")).toBeNull();
    expect(flashEnd(null, "race")).toBeNull();
    const done = aList(aStage("gate", [flash("race", 30, { state: "done" })]));
    expect(flashEnd(done, "race")).toBeNull();
  });

  it("says that an open quest pays twice, only while its boost runs", () => {
    const twofold = { multiplier: 2, endsAt: at(20) };
    const quests = aList(
      aStage("gate", [
        aQuest("now", { boost: twofold }),
        aQuest("done", { boost: twofold, state: "done" }),
        aQuest("over", { boost: { multiplier: 2, endsAt: at(-1) } }),
        aQuest("plain"),
      ]),
    );
    const twice = (id: string) => paysTwice(quests, id, NOW);
    expect(["now", "done", "over", "plain", "elsewhere"].map(twice)).toEqual([
      true,
      false,
      false,
      false,
      false,
    ]);
    expect(paysTwice(null, "now", NOW)).toBe(false);
  });

  it("names the next opening of a quest that is still to do", () => {
    const quests = aList(
      aStage("gate", [
        aQuest("late", { state: "not_yet", opensAt: at(90) }),
        aQuest("soon", { state: "not_yet", opensAt: at(45) }),
        aQuest("past", { opensAt: at(-45) }),
        aQuest("done", { state: "done", opensAt: at(10) }),
        aQuest("paused", { state: "paused", opensAt: at(5) }),
      ]),
    );
    expect(nextOpening(quests, NOW)).toBe(at(45));
    expect(nextOpening(aList(aStage("gate", [aQuest("a")])), NOW)).toBeNull();
    expect(nextOpening(null, NOW)).toBeNull();
  });
});

describe("the time left", () => {
  it("counts by the second in the last ten minutes only, as a poll does", () => {
    expect(secondsCount(at(9), NOW)).toBe(true);
    expect(secondsCount(at(10), NOW)).toBe(false);
    expect(lastMinutes(at(10), NOW)).toBeNull();
    expect(lastMinutes(new Date(NOW + 581_000).toISOString(), NOW)).toBe("9:41");
    expect(lastMinutes(at(-1), NOW)).toBe("0:00");
  });
});
