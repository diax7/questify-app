import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pageHold, STILL_MS, wayOf } from "#src/event/hold.ts";

describe("how a part of Home comes and goes", () => {
  const page = { seen: 840, gone: 560, from: 170 };

  it("holds what a person reads under it, and opens downwards near the end of the screen", () => {
    expect(wayOf({ top: 300, height: 0 }, true, page)).toBe("holds");
    // Scrolled past: nobody sees it come.
    expect(wayOf({ top: -900, height: 0 }, true, page)).toBe("holds");
    expect(wayOf({ top: 700, height: 0 }, true, page)).toBe("glides");
    expect(wayOf({ top: 1400, height: 0 }, true, page)).toBe("glides");
  });

  it("moves nothing while the town is still in view, however much of the page the screen shows", () => {
    const opened = { seen: 3600, gone: 0, from: 170 };
    expect(wayOf({ top: 900, height: 0 }, true, opened)).toBe("glides");
    expect(wayOf({ top: 900, height: 0 }, true, { ...opened, gone: 169 })).toBe("glides");
    expect(wayOf({ top: 900, height: 0 }, true, { ...opened, gone: 170 })).toBe("holds");
    // A wide page has two halves: it never holds, however far it was scrolled.
    const wide = { seen: 840, gone: 900, from: Number.POSITIVE_INFINITY };
    expect(wayOf({ top: 100, height: 0 }, true, wide)).toBe("glides");
  });

  it("closes the same way, as far as the page can give the room back", () => {
    expect(wayOf({ top: 300, height: 130 }, false, page)).toBe("holds");
    expect(wayOf({ top: 300, height: 230 }, false, { ...page, gone: 200 })).toBe("glides");
    expect(wayOf({ top: 500, height: 130 }, false, page)).toBe("glides");
  });
});

const aPage = () => {
  const scrollTo = vi.fn();
  return { scrollTo, hold: pageHold(() => ({ seen: 840, from: 170 }), scrollTo) };
};

describe("the page of the town", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("changes nothing under a finger, nor while it still moves", () => {
    const { hold } = aPage();
    const then = vi.fn();
    hold.touch(true);
    hold.whenStill(then);
    vi.advanceTimersByTime(5_000);
    expect(then).not.toHaveBeenCalled();
    hold.touch(false);
    // It rolls on after the finger has left.
    for (const y of [40, 80, 100]) {
      vi.advanceTimersByTime(STILL_MS - 20);
      hold.scrolled(y);
    }
    expect(then).not.toHaveBeenCalled();
    vi.advanceTimersByTime(STILL_MS);
    expect(then).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5_000);
    expect(then).toHaveBeenCalledTimes(1);
  });

  it("waits for a drag as well, which a phone tells apart from a touch", () => {
    const { hold } = aPage();
    const then = vi.fn();
    hold.touch(true);
    hold.drag(true);
    hold.touch(false);
    hold.whenStill(then);
    vi.advanceTimersByTime(5_000);
    expect(then).not.toHaveBeenCalled();
    hold.drag(false);
    vi.advanceTimersByTime(STILL_MS);
    expect(then).toHaveBeenCalledTimes(1);
  });

  it("forgets what was called off", () => {
    const { hold } = aPage();
    const [off, stays] = [vi.fn(), vi.fn()];
    const callOff = hold.whenStill(off);
    hold.whenStill(stays);
    callOff();
    vi.advanceTimersByTime(STILL_MS);
    expect(off).not.toHaveBeenCalled();
    expect(stays).toHaveBeenCalledTimes(1);
  });

  it("moves with what grew above, from where it is", () => {
    const { hold, scrollTo } = aPage();
    expect(hold.wayFor({ top: 300, height: 0 }, true)).toBe("glides");
    hold.scrolled(560);
    expect(hold.wayFor({ top: 300, height: 0 }, true)).toBe("holds");
    hold.shift(129);
    hold.shift(0);
    hold.shift(-129);
    expect(scrollTo.mock.calls).toEqual([[689], [560]]);
    expect(hold.wayFor({ top: 300, height: 600 }, false)).toBe("glides");
  });
});
