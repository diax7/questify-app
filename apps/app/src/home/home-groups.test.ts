import { describe, expect, it } from "vitest";
import type { MyEvent } from "#src/event/launch.ts";
import { groupEvents } from "#src/home/home-groups.ts";

const event = (id: string, statusNow: string, extra: Partial<MyEvent> = {}): MyEvent => ({
  id,
  joinCode: id.toUpperCase(),
  name: { ar: null, en: id },
  statusNow,
  status: "active",
  ...extra,
});

const ids = (events: readonly MyEvent[]) => events.map((one) => one.id);
const NOW = Date.parse("2026-10-01T10:00:00Z");

describe("groupEvents", () => {
  it("puts each event in the group of its status now", () => {
    const groups = groupEvents(
      [
        event("a", "live"),
        event("b", "scheduled"),
        event("c", "ended"),
        event("d", "archived"),
        event("e", "draft"),
      ],
      NOW,
    );
    expect(ids(groups.live)).toEqual(["a"]);
    expect(ids(groups.upcoming).sort()).toEqual(["b", "e"]);
    expect(ids(groups.past).sort()).toEqual(["c", "d"]);
  });

  it("moves an event on by the clock, as the gate does, when the list is older than its start or end", () => {
    const [begins, ends] = ["2026-10-01T09:00:00Z", "2026-10-01T12:00:00Z"].map((time) => ({
      at: Date.parse(time),
      time,
    }));
    const events = [event("a", "scheduled", { startsAt: begins!.time, endsAt: ends!.time })];
    expect(ids(groupEvents(events, begins!.at - 1).upcoming)).toEqual(["a"]);
    expect(ids(groupEvents(events, begins!.at).live)).toEqual(["a"]);
    expect(ids(groupEvents(events, ends!.at).past)).toEqual(["a"]);
  });

  it("lists upcoming events soonest first and undated ones last", () => {
    const groups = groupEvents(
      [
        event("late", "scheduled", { startsAt: "2026-12-01T10:00:00.000Z" }),
        event("none", "draft", { startsAt: null }),
        event("soon", "scheduled", { startsAt: "2026-11-01T10:00:00.000Z" }),
      ],
      NOW,
    );
    expect(ids(groups.upcoming)).toEqual(["soon", "late", "none"]);
  });

  it("lists past events newest first by their end, then their start", () => {
    const groups = groupEvents(
      [
        event("old", "ended", { endsAt: "2026-01-02T10:00:00.000Z" }),
        event("new", "archived", { endsAt: "2026-09-02T10:00:00.000Z" }),
        event("start-only", "ended", { startsAt: "2026-05-01T10:00:00.000Z" }),
        event("undated", "ended"),
      ],
      NOW,
    );
    expect(ids(groups.past)).toEqual(["new", "start-only", "old", "undated"]);
  });

  it("keeps the server's order for equal dates and shows pending and declined requests with their event", () => {
    const groups = groupEvents(
      [
        event("first", "scheduled", { status: "pending" }),
        event("second", "scheduled", { status: "declined" }),
      ],
      NOW,
    );
    expect(ids(groups.upcoming)).toEqual(["first", "second"]);
  });

  it("returns three empty groups for no events", () => {
    expect(groupEvents([], NOW)).toEqual({ live: [], upcoming: [], past: [] });
  });

  it("does not change the list it was given", () => {
    const given = [
      event("b", "scheduled", { startsAt: "2026-12-01T00:00:00Z" }),
      event("a", "scheduled", { startsAt: "2026-11-01T00:00:00Z" }),
    ];
    groupEvents(given, NOW);
    expect(ids(given)).toEqual(["b", "a"]);
  });
});
