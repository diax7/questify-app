import { describe, expect, it } from "vitest";
import type { Place, Results, ResultsState } from "#src/lib/prizes.ts";
import {
  RESULT_STEPS,
  deadlineFits,
  momentTyped,
  nextAct,
  offeredDeadline,
  piecesOf,
  prizesOut,
  stepState,
  tiedAmong,
} from "#src/lib/result-steps.ts";

const PRIZE = { id: "p1", kind: "item", name: { ar: null, en: "Lantern" } } as const;

/** Places whose prizes stand as given; null for a place without a prize. */
const places = (...statuses: (string | null)[]): Place[] =>
  statuses.map((prizeStatus, index) => ({
    rank: index + 1,
    enrollmentId: `e${index}`,
    player: { username: `p${index}`, avatar: "fox" },
    score: 10,
    openFlags: 0,
    flagKinds: [],
    prize: prizeStatus === null ? null : PRIZE,
    prizeStatus: prizeStatus === "" ? null : prizeStatus,
  }));

const states = (state: ResultsState, among: readonly Place[]) =>
  RESULT_STEPS.map((step) =>
    stepState(step, { state, places: among } satisfies Pick<Results, "state" | "places">),
  );

describe("the three steps after an event", () => {
  it("wait until it is over, then come one after another", () => {
    const three = places("", "", null);
    expect(states("not_ended", three)).toEqual(["later", "later", "later"]);
    expect(states("open", three)).toEqual(["now", "later", "later"]);
    expect(states("confirmed", three)).toEqual(["done", "now", "later"]);
    expect(states("revealed", places("reserved", "handed_over"))).toEqual(["done", "done", "now"]);
  });

  it("ends once no prize waits at the desk, also when one was never collected", () => {
    expect(states("revealed", places("handed_over", "expired", "cancelled"))).toEqual([
      "done",
      "done",
      "done",
    ]);
  });

  it("counts the prizes of the places, and none for a place without one", () => {
    const among = places("handed_over", "reserved", "reserved", "expired", null);
    expect(prizesOut(among)).toEqual({ all: 4, given: 1, waiting: 2 });
    expect(prizesOut([])).toEqual({ all: 0, given: 0, waiting: 0 });
  });
});

describe("how many pieces of a prize the desk needs", () => {
  const prize = { id: "p1", rankFrom: 1, rankTo: 4 };

  it("is one for each of its places until the results are confirmed", () => {
    const among = places("", "", null);
    for (const state of ["not_ended", "open"] as const) {
      expect(piecesOf(prize, { state, places: among })).toEqual({ needed: 4, out: null });
    }
    expect(piecesOf(prize, undefined)).toEqual({ needed: 4, out: null });
  });

  it("is then one for each that somebody took, and from the reveal on what became of them", () => {
    const among = places("reserved", "handed_over", "expired", null);
    expect(piecesOf(prize, { state: "confirmed", places: among })).toEqual({
      needed: 3,
      out: null,
    });
    expect(piecesOf(prize, { state: "revealed", places: among })).toEqual({
      needed: 3,
      out: { all: 3, given: 1, waiting: 1 },
    });
    expect(piecesOf({ ...prize, id: "p2" }, { state: "revealed", places: among }).needed).toBe(0);
  });
});

/** Places in their order, by their points; as many of the first as `winners` says win the same prize. */
const ranked = (scores: readonly number[], winners = 0) =>
  scores.map((score, index) => ({
    rank: index + 1,
    enrollmentId: `e${index + 1}`,
    score,
    prize: index < winners ? PRIZE : null,
  }));

describe("a tie", () => {
  it("is told about everybody with the same points where it decides a prize or a place on the podium", () => {
    expect([...tiedAmong(ranked([495, 415, 355, 355, 350]))]).toEqual(["e3", "e4"]);
    expect([...tiedAmong(ranked([90, 80, 70, 60, 50, 50, 50], 5))]).toEqual(["e5", "e6", "e7"]);
  });

  it("is not told where nothing hangs on it, nor of different points", () => {
    expect(tiedAmong(ranked([90, 80, 70, 20, 20, 20])).size).toBe(0);
    expect(tiedAmong(ranked([90, 80, 70, 60, 60], 5)).size).toBe(0);
    expect(tiedAmong(ranked([90, 80, 70], 3)).size).toBe(0);
    expect(tiedAmong([]).size).toBe(0);
  });
});

const act = (change: Partial<Parameters<typeof nextAct>[0]>) =>
  nextAct({ status: "ended", results: "open", owner: true, paying: false, waiting: 0, ...change });

describe("the page's one button", () => {
  it("adds a prize while the event is to come, for an editor too, and does nothing while it is live", () => {
    expect(act({ status: "draft", results: "not_ended", owner: false })).toBe("add");
    expect(act({ status: "scheduled", results: null })).toBe("add");
    expect(act({ status: "live", results: "not_ended" })).toBeNull();
    expect(act({ status: undefined, results: null })).toBeNull();
  });

  it("is the owner's next step after the end", () => {
    expect(act({})).toBe("confirm");
    expect(act({ paying: true })).toBe("settle");
    expect(act({ results: "confirmed", paying: true })).toBe("reveal");
    expect(act({ results: "revealed" })).toBeNull();
    expect(act({ results: null })).toBeNull();
  });

  it("shows the whole team who still waits for a prize, once the winners are known and as long as somebody does", () => {
    for (const owner of [true, false]) {
      expect(act({ results: "revealed", waiting: 3, owner })).toBe("handOver");
      expect(act({ results: "revealed", waiting: 0, owner })).toBeNull();
    }
    expect(act({ results: "confirmed", waiting: 3 })).toBe("reveal");
  });

  it("is not there for an editor before the reveal, nor in an archived event", () => {
    expect(act({ owner: false })).toBeNull();
    expect(act({ owner: false, results: "confirmed" })).toBeNull();
    expect(act({ status: "archived" })).toBeNull();
    expect(act({ status: "archived", results: "revealed", waiting: 3 })).toBeNull();
  });
});

describe("the last moment to collect a prize", () => {
  const now = Date.parse("2026-12-24T18:10:00.000Z");
  const after = (hours: number) => new Date(now + hours * 3_600_000);

  it("lies between an hour and 60 days from now", () => {
    expect(deadlineFits(after(0.9), now)).toBe(false);
    expect(deadlineFits(after(1), now)).toBe(true);
    expect(deadlineFits(after(60 * 24), now)).toBe(true);
    expect(deadlineFits(after(60 * 24 + 1), now)).toBe(false);
  });

  /** The desk's hours: the evening before, and the one that ends this many hours from now. */
  const desk = (closes: number) => [
    { opensAt: after(-26).toISOString(), closesAt: after(-22).toISOString() },
    { opensAt: after(closes - 5).toISOString(), closesAt: after(closes).toISOString() },
  ];

  it("opens with the desk's last closing, also on the last evening, when the server offers none", () => {
    expect(offeredDeadline({ offered: null, hours: desk(4) }, now)).toEqual(after(4));
    const late = { offered: after(72).toISOString(), hours: desk(72) };
    expect(offeredDeadline(late, now)).toEqual(after(72));
  });

  it("opens with what the server offers for a desk without hours, or one that closes in many weeks", () => {
    const offered = after(48).toISOString();
    expect(offeredDeadline({ offered, hours: null }, now)).toEqual(after(48));
    expect(offeredDeadline({ offered, hours: desk(24 * 90) }, now)).toEqual(after(48));
  });

  it("opens empty once the desk has closed for good", () => {
    expect(offeredDeadline({ offered: null, hours: desk(0.5) }, now)).toBeNull();
    expect(offeredDeadline({ offered: null, hours: desk(-2) }, now)).toBeNull();
    expect(offeredDeadline({ offered: null, hours: null }, now)).toBeNull();
  });

  it("is read on the event's own clock, and is nothing while the field is empty", () => {
    expect(momentTyped("2026-12-27T23:00", "Asia/Riyadh")?.toISOString()).toBe(
      "2026-12-27T20:00:00.000Z",
    );
    expect(momentTyped("", "Asia/Riyadh")).toBeNull();
    expect(momentTyped("soon", "Asia/Riyadh")).toBeNull();
  });
});
