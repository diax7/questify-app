import { describe, expect, it } from "vitest";
import {
  LOST_MS,
  RELOAD_MS,
  STALE_MS,
  changesInMs,
  driftOf,
  freshnessOf,
  mayReload,
} from "#src/lib/screen-life.ts";

describe("how old the data on the screen is (CP5)", () => {
  it("says so after 12 seconds, inside the 20 the audit allows, and gives up after 5 minutes", () => {
    expect(STALE_MS).toBe(12_000);
    expect(LOST_MS).toBe(300_000);
    expect(freshnessOf(0)).toBe("live");
    expect(freshnessOf(STALE_MS - 1)).toBe("live");
    expect(freshnessOf(STALE_MS)).toBe("stale");
    expect(freshnessOf(LOST_MS - 1)).toBe("stale");
    expect(freshnessOf(LOST_MS)).toBe("lost");
  });

  it("names the wait until it reads differently", () => {
    expect(changesInMs(0)).toBe(STALE_MS);
    expect(changesInMs(STALE_MS)).toBe(LOST_MS - STALE_MS);
    expect(changesInMs(LOST_MS)).toBeNull();
  });
});

describe("loading itself again", () => {
  const due = { upMs: RELOAD_MS, ageMs: 100, from: "ranking", to: "join" } as const;

  it("waits six hours, for a change of scene right after a good answer", () => {
    expect(mayReload(due)).toBe(true);
    expect(mayReload({ ...due, from: undefined })).toBe(true);
    expect(mayReload({ ...due, upMs: RELOAD_MS - 1 })).toBe(false);
    expect(mayReload({ ...due, ageMs: 10_001 })).toBe(false);
  });

  it("never does it around the finale or a Cheers moment", () => {
    for (const scene of ["finale", "cheers"] as const) {
      expect(mayReload({ ...due, to: scene })).toBe(false);
      expect(mayReload({ ...due, from: scene })).toBe(false);
    }
  });
});

describe("the drift against burn-in", () => {
  it("stays within half a unit, never jumps, and is back where it began after 8 minutes", () => {
    const path = Array.from({ length: 33 }, (_, turn) => driftOf(turn));
    for (const [index, at] of path.entries()) {
      expect(Math.hypot(at.x, at.y)).toBeCloseTo(0.25, 2);
      const before = path[index - 1];
      if (before !== undefined) {
        expect(Math.hypot(at.x - before.x, at.y - before.y)).toBeLessThan(0.06);
      }
    }
    expect(driftOf(32)).toEqual(driftOf(0));
  });
});
