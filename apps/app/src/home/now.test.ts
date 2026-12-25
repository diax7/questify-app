import { describe, expect, it } from "vitest";
import type { MyEvent } from "#src/event/launch.ts";
import { nowOf, phaseOf } from "#src/home/now.ts";

const HOUR = 3_600_000;
const NOW = Date.parse("2026-12-24T18:00:00Z");
const at = (hours: number) => new Date(NOW + hours * HOUR).toISOString();

const event = (id: string, statusNow: string, from: number, to: number, more = {}): MyEvent => ({
  id,
  joinCode: id.toUpperCase(),
  name: { ar: null, en: id },
  statusNow,
  status: "active",
  startsAt: at(from),
  endsAt: at(to),
  ...more,
});
const pending = { status: "pending" } as const;

describe("where an event stands in time", () => {
  it("follows the server's word", () => {
    expect(phaseOf(event("a", "live", -2, 5), NOW)).toBe("live");
    expect(phaseOf(event("a", "scheduled", 2, 5), NOW)).toBe("soon");
    expect(phaseOf(event("a", "ended", -5, -2), NOW)).toBe("over");
    expect(phaseOf(event("a", "archived", -5, -2), NOW)).toBe("over");
    expect(phaseOf(event("a", "draft", -5, -2), NOW)).toBe("soon");
  });

  it("moves on by the clock when the list is older than the start or the end", () => {
    expect(phaseOf(event("a", "scheduled", -1, 5), NOW)).toBe("live");
    expect(phaseOf(event("a", "live", -5, -1), NOW)).toBe("over");
    expect(phaseOf(event("a", "scheduled", -5, -1), NOW)).toBe("over");
  });

  it("says nothing the dates do not say", () => {
    const undated = { startsAt: null, endsAt: undefined };
    expect(phaseOf(event("a", "live", 0, 0, undated), NOW)).toBe("live");
    expect(phaseOf(event("a", "scheduled", 0, 0, undated), NOW)).toBe("soon");
  });
});

function pick(events: MyEvent[], recent = {}): string | null {
  const now = nowOf(events, recent, NOW);
  return now === null ? null : `${now.state} ${now.event.id}`;
}

describe("the one event Home is about", () => {
  it("is the live one opened last on this phone", () => {
    const events = [
      event("a", "live", -2, 1),
      event("b", "live", -2, 9),
      event("c", "live", -2, 5),
    ];
    expect(pick(events, { b: 5, c: 9 })).toBe("live c");
    expect(pick(events, { b: 9 })).toBe("live b");
  });

  it("is the live one that ends first when none of them was opened here", () => {
    const events = [
      event("a", "live", -2, 9),
      event("b", "live", -2, 1),
      event("z", "ended", -9, -3),
    ];
    expect(pick(events)).toBe("live b");
    expect(pick(events, { z: 99 })).toBe("live b");
  });

  it("is one that begins within hours before a live one that waits for the organizer", () => {
    const waits = event("b", "live", -2, 9, pending);
    expect(pick([event("a", "scheduled", 2, 9), waits])).toBe("soon a");
    expect(pick([event("a", "scheduled", 2, 9, pending), waits])).toBe("waiting b");
    expect(pick([event("a", "scheduled", 30, 40), waits])).toBe("waiting b");
    expect(pick([event("a", "scheduled", 2, 9), waits, event("c", "live", -2, 9)])).toBe("live c");
  });

  it("is the next to begin, let in or not, and one without a date last", () => {
    const rehearsal = event("draft", "draft", 0, 0, { startsAt: null, endsAt: null });
    expect(pick([rehearsal, event("a", "scheduled", 9, 12), event("b", "scheduled", 2, 4)])).toBe(
      "soon b",
    );
    expect(pick([event("a", "scheduled", 30, 40), event("b", "scheduled", 20, 24, pending)])).toBe(
      "waiting b",
    );
    expect(pick([rehearsal])).toBe("soon draft");
  });

  it("is the one that has just ended for two weeks, and then none", () => {
    const events = [event("old", "archived", -900, -800), event("new", "ended", -50, -24)];
    expect(pick(events)).toBe("over new");
    expect(pick([event("old", "archived", -900, -800)])).toBeNull();
    expect(pick([event("undated", "ended", 0, 0, { endsAt: null })])).toBeNull();
  });

  it("is never a request that was declined, nor a past one that was never let in", () => {
    expect(pick([event("a", "live", -2, 9, { status: "declined" })])).toBeNull();
    expect(pick([event("a", "ended", -9, -2, pending)])).toBeNull();
    expect(pick([])).toBeNull();
  });
});
