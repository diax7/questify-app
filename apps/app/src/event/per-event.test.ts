import { describe, expect, it } from "vitest";
import { perEvent } from "#src/event/per-event.ts";

describe("what the phone knows of an event", () => {
  it("is what was noted last, for each event by itself, until it is taken away", () => {
    const points = perEvent<number>();
    points.note("a", 10);
    points.note("b", 20);
    points.note("a", 15);
    expect([points.of("a"), points.of("b"), points.of("c")]).toEqual([15, 20, null]);
    points.note("a", null);
    expect(points.of("a")).toBeNull();
  });

  it("takes an answer that was asked for earlier", () => {
    const points = perEvent<number>();
    const note = points.asks();
    note("a", 10);
    expect(points.of("a")).toBe(10);
  });

  it("is empty after a sign-out, and an answer that was still on its way then stays out", () => {
    const points = perEvent<number>();
    points.note("a", 10);
    const late = points.asks();
    points.empty();
    late("a", 10);
    expect(points.of("a")).toBeNull();
    // The next person's own answers count.
    points.asks()("a", 3);
    expect(points.of("a")).toBe(3);
  });
});
