import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { holdClock, screen } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import type { HeldPrize } from "#src/event/held-prizes.ts";

vi.mock("#src/event/LiveContext.tsx", () => ({ useLive: () => ({ clockOffsetMs: 0 }) }));

const { heldUntil, nextChange, nextPickupChange, pickupNeedsCheck, usePickupClock } =
  await import("#src/event/PickupPassClock.ts");

const NOW = Date.parse("2030-01-01T10:00:00Z");
const after = (delay: number) => new Date(NOW + delay).toISOString();
const MINUTE = 60_000;
/** A reservation with 57 minutes and nine tenths of a second left. */
const prize: HeldPrize = {
  id: "receipt-1",
  name: { en: "Lantern", ar: "فانوس" },
  reservedUntil: after(57 * MINUTE + 900),
  collectUntil: null,
  source: "shop",
};
const NOTHING = { draws: [], reads: [] };

describe("a reservation's deadline", () => {
  it("needs the server's word once it has passed, or cannot be read", () => {
    expect(pickupNeedsCheck({ ...prize, reservedUntil: after(1) }, NOW)).toBe(false);
    expect(pickupNeedsCheck({ ...prize, reservedUntil: null }, NOW)).toBe(false);
    for (const reservedUntil of [after(-1), after(0), "invalid"]) {
      expect(pickupNeedsCheck({ ...prize, reservedUntil }, NOW)).toBe(true);
    }
  });

  it("waits for a Collect that runs past it (ADR-151)", () => {
    const late = { ...prize, reservedUntil: after(-1), collectUntil: after(4 * MINUTE) };
    expect(heldUntil(late)).toBe(late.collectUntil);
    expect(pickupNeedsCheck(late, NOW)).toBe(false);
    expect(nextPickupChange([late], NOW)).toEqual({
      tick: NOW + 4 * MINUTE,
      recheck: NOW + 4 * MINUTE,
    });
    expect(pickupNeedsCheck(late, NOW + 4 * MINUTE)).toBe(true);
    // One that ends before it changes nothing about it.
    const early = { ...prize, collectUntil: after(4 * MINUTE) };
    expect(heldUntil(early)).toBe(early.reservedUntil);
    expect(heldUntil({ ...prize, reservedUntil: null })).toBeNull();
  });

  it("ticks at the earliest minute rollover, end of Collect or actual pickup deadline", () => {
    const first = { ...prize, reservedUntil: after(MINUTE) };
    const ready = { ...prize, collectUntil: after(500) };
    expect(nextPickupChange([prize, first], NOW)).toEqual({
      tick: NOW + 900,
      recheck: NOW + MINUTE,
    });
    expect(nextPickupChange([ready, first], NOW).tick).toBe(NOW + 500);
    expect(nextPickupChange([ready, first], NOW + 500).tick).toBe(NOW + 900);
    expect(nextPickupChange([first], NOW).tick).toBe(NOW + MINUTE);
    expect(nextPickupChange([first], NOW + MINUTE)).toEqual({ tick: Infinity, recheck: Infinity });
  });

  it("ticks for a prize that was won when its last hour begins, and then with every minute", () => {
    const won = { ...prize, source: "rank" as const, reservedUntil: after(180 * MINUTE + 900) };
    expect(nextPickupChange([won], NOW).tick).toBe(NOW + 120 * MINUTE + 900);
    expect(nextPickupChange([won], NOW + 120 * MINUTE + 900).tick).toBe(NOW + 121 * MINUTE + 900);
    expect(nextPickupChange([won], NOW + 180 * MINUTE).tick).toBe(NOW + 180 * MINUTE + 900);
  });
});

describe("the other turns of a page", () => {
  it("draws when a prize opens, and asks a second after the desk or the shop has turned", () => {
    const turns = { draws: [null, after(-5), after(4_000)], reads: [after(9_000), null, "never"] };
    expect(nextChange([], turns, NOW)).toEqual({ tick: NOW + 4_000, recheck: NOW + 10_000 });
    expect(nextChange([], turns, NOW + 4_000).tick).toBe(NOW + 10_000);
    // Between the turn and the question the page still waits for the word.
    expect(nextChange([], turns, NOW + 9_500).recheck).toBe(NOW + 10_000);
    expect(nextChange([], turns, NOW + 10_000)).toEqual({ tick: Infinity, recheck: Infinity });
  });

  it("goes by whatever comes first", () => {
    const turns = { ...NOTHING, reads: [after(30 * MINUTE)] };
    expect(nextChange([prize], turns, NOW)).toEqual({
      tick: NOW + 900,
      recheck: NOW + 30 * MINUTE + 1_000,
    });
  });
});

describe("the clock of a page", () => {
  beforeEach(() => {
    holdClock();
    vi.setSystemTime(NOW);
    screen.shown();
  });
  afterEach(() => void vi.useRealTimers());

  it("keeps its time within a minute, so what is drawn again for another reason stays as it is", async () => {
    const refresh = vi.fn();
    const none: readonly HeldPrize[] = [];
    const turns = { draws: [after(20_000)], reads: [after(40_000)] };
    const hook = await runHook(() => usePickupClock(none, refresh, turns));
    await hook.does(() => vi.advanceTimersByTimeAsync(10_000));
    await hook.draws();
    expect(hook.now()).toBe(NOW);
    // A prize opens: the page draws itself with the exact time.
    await hook.does(() => vi.advanceTimersByTimeAsync(10_000));
    expect(hook.now()).toBe(NOW + 20_000);
    expect(refresh).not.toHaveBeenCalled();
    // The desk opens: a second later the server is asked.
    await hook.does(() => vi.advanceTimersByTimeAsync(21_000));
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.setSystemTime(NOW + MINUTE);
    await hook.draws();
    expect(hook.now()).toBe(NOW + MINUTE);
    await hook.leaves();
  });

  it("asks at a reservation's deadline, and not while another page is in front", async () => {
    const refresh = vi.fn();
    const mine = [{ ...prize, reservedUntil: after(2 * MINUTE) }];
    const hook = await runHook(() => usePickupClock(mine, refresh));
    await hook.does(() => vi.advanceTimersByTimeAsync(MINUTE));
    expect(hook.now()).toBe(NOW + MINUTE);
    await hook.does(screen.covered);
    await hook.does(() => vi.advanceTimersByTimeAsync(5 * MINUTE));
    expect(refresh).not.toHaveBeenCalled();
    await hook.leaves();

    vi.setSystemTime(NOW);
    screen.shown();
    const again = await runHook(() => usePickupClock(mine, refresh));
    await again.does(() => vi.advanceTimersByTimeAsync(MINUTE));
    expect(refresh).not.toHaveBeenCalled();
    await again.does(() => vi.advanceTimersByTimeAsync(MINUTE));
    expect(refresh).toHaveBeenCalledTimes(1);
    await again.leaves();
  });
});
