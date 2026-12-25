import { describe, expect, it } from "vitest";
import type { FinaleView } from "#src/lib/big-screen.ts";
import { STALE_MS } from "#src/lib/screen-life.ts";
import {
  REVEAL_LATE_MS,
  REVEAL_MS,
  revealStart,
  revealTimes,
  revealViewOf,
} from "#src/lib/screen-reveal.ts";

const WAITING: FinaleView = { phase: "waiting", startsAt: 0 };
const REVEALED: FinaleView = { phase: "reveal", startsAt: 0, names: "username", winners: [] };

describe("the winners' reveal (ADR-855)", () => {
  it("brings ten winners from the last to the second, then a quiet, then the first, in about 18 seconds", () => {
    const times = revealTimes(10);
    expect(times.toReversed()).toEqual([
      0, 1200, 2400, 3600, 4800, 6000, 7200, 8400, 10_000, 13_600,
    ]);
    expect((times[0] ?? 0) + REVEAL_MS.first).toBe(18_000);
  });

  it("starts later in the list with fewer winners", () => {
    expect(revealTimes(3)).toEqual([5200, 1600, 0]);
    expect(revealTimes(1)).toEqual([REVEAL_MS.hush]);
    expect(revealTimes(0)).toEqual([]);
  });

  it("shows one more winner at a time and says when the next comes", () => {
    expect(revealViewOf(10, 0)).toEqual({ shown: 1, alone: false, nextIn: 1200 });
    expect(revealViewOf(10, 1199)).toEqual({ shown: 1, alone: false, nextIn: 1 });
    expect(revealViewOf(10, 1200)).toMatchObject({ shown: 2, alone: false });
    expect(revealViewOf(10, 13_599)).toEqual({ shown: 9, alone: false, nextIn: 1 });
  });

  it("gives the first the whole screen, then shows the full list for good", () => {
    expect(revealViewOf(10, 13_600)).toEqual({ shown: 10, alone: true, nextIn: 4400 });
    expect(revealViewOf(10, 18_000)).toEqual({ shown: 10, alone: false, nextIn: null });
    expect(revealViewOf(10, Number.POSITIVE_INFINITY)).toEqual({
      shown: 10,
      alone: false,
      nextIn: null,
    });
    expect(revealViewOf(0, 0)).toEqual({ shown: 0, alone: false, nextIn: null });
  });

  it("ends, whatever the number of winners: every step leads to a later one", () => {
    for (let count = 0; count <= 10; count += 1) {
      let elapsed = 0;
      let steps = 0;
      for (
        let view = revealViewOf(count, elapsed);
        view.nextIn !== null;
        view = revealViewOf(count, elapsed)
      ) {
        expect(view.nextIn).toBeGreaterThan(0);
        elapsed += view.nextIn;
        steps += 1;
        expect(steps).toBeLessThanOrEqual(count + 1);
      }
      expect(revealViewOf(count, elapsed).shown).toBe(count);
    }
  });
});

describe("whether a screen plays the reveal", () => {
  it("starts it on the answer that brings the winners, and goes on from there", () => {
    const now = 100_000;
    expect(revealStart({ finale: WAITING, at: now - 3000 }, REVEALED, now, null)).toBe(now);
    expect(revealStart({ finale: REVEALED, at: now }, REVEALED, now + 3000, now)).toBe(now);
  });

  it("shows the full list at once when it opens late, or was out of touch while it happened", () => {
    const now = 100_000;
    expect(revealStart(undefined, REVEALED, now, null)).toBeNull();
    expect(revealStart({ finale: null, at: now - 3000 }, REVEALED, now, null)).toBeNull();
    expect(
      revealStart({ finale: WAITING, at: now - REVEAL_LATE_MS }, REVEALED, now, null),
    ).toBeNull();
    expect(revealStart({ finale: REVEALED, at: now - 3000 }, REVEALED, now, null)).toBeNull();
  });

  it("still plays it after a few seconds without the network: the hall has waited for this", () => {
    const now = 100_000;
    expect(revealStart({ finale: WAITING, at: now - STALE_MS }, REVEALED, now, null)).toBe(now);
    expect(revealStart({ finale: WAITING, at: now - 45_000 }, REVEALED, now, null)).toBe(now);
  });

  it("does not start again after a gap in the middle, and forgets it once the finale is cleared", () => {
    const now = 100_000;
    expect(revealStart({ finale: REVEALED, at: now }, REVEALED, now + 60_000, now)).toBe(now);
    expect(revealStart({ finale: REVEALED, at: now }, null, now + 3000, now)).toBeNull();
    expect(revealStart({ finale: REVEALED, at: now }, WAITING, now + 3000, now)).toBeNull();
  });
});
