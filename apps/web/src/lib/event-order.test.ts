import { describe, expect, it } from "vitest";
import { STATUSES, byState } from "#src/lib/event-order.ts";
import type { EventStatus } from "#src/lib/events.ts";

const event = (id: string, statusNow: EventStatus, from: string, to = from) => ({
  id,
  statusNow,
  startsAt: `2026-${from}T10:00:00Z`,
  endsAt: `2026-${to}T20:00:00Z`,
});

const NOW = Date.parse("2026-12-24T12:00:00Z");
const order = (events: readonly ReturnType<typeof event>[]) =>
  byState(events, NOW).map(({ id }) => id);

describe("the events of an organizer", () => {
  it("stand by what matters now: what runs, what comes, what is being made, what is over", () => {
    expect(
      order([
        event("old", "archived", "01-05"),
        event("gala", "ended", "12-01"),
        event("plan", "draft", "11-01"),
        event("eve", "scheduled", "12-31"),
        event("fair", "live", "12-24"),
      ]),
    ).toEqual(["fair", "eve", "plan", "gala", "old"]);
  });

  it("have the nearest first until the end, and the latest first after it", () => {
    expect(
      order([
        event("autumn", "ended", "10-01"),
        event("late", "scheduled", "12-30"),
        event("long", "live", "12-20", "12-29"),
        event("winter", "ended", "12-10"),
        event("soon", "scheduled", "12-26"),
        event("short", "live", "12-24"),
      ]),
    ).toEqual(["short", "long", "soon", "late", "winter", "autumn"]);
  });

  it("have the drafts that can still be held before those whose day has passed", () => {
    expect(
      order([
        event("spring", "draft", "03-01"),
        event("eve", "draft", "12-31"),
        event("autumn", "draft", "10-01"),
        event("next", "draft", "12-26"),
        event("today", "draft", "12-24"),
      ]),
    ).toEqual(["today", "next", "eve", "autumn", "spring"]);
  });

  it("are all there, in every state", () => {
    expect(order(STATUSES.map((status) => event(status, status, "12-01")))).toEqual([...STATUSES]);
  });
});
