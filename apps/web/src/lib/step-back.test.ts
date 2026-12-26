import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stepBack } from "#src/lib/step-back.ts";

/** A browser that steps back only when `arrive` is called, as a real one does it a moment later. */
function browser() {
  const back = vi.fn();
  const window = Object.assign(new EventTarget(), { history: { back } });
  vi.stubGlobal("window", window);
  return { back, arrive: () => window.dispatchEvent(new Event("popstate")) };
}

describe("a step back in the browser's history", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    window.dispatchEvent(new Event("popstate"));
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("is taken once when several drawers of a page give up together", () => {
    const { back, arrive } = browser();
    stepBack();
    stepBack();
    stepBack();
    expect(back).toHaveBeenCalledTimes(1);
    arrive();
    expect(back).toHaveBeenCalledTimes(1);
  });

  it("is taken again for the next drawer", () => {
    const { back, arrive } = browser();
    stepBack();
    arrive();
    stepBack();
    expect(back).toHaveBeenCalledTimes(2);
  });

  it("never leaves a drawer that cannot be closed: a step that did not come is asked for anew", () => {
    const { back } = browser();
    stepBack();
    vi.advanceTimersByTime(1_001);
    stepBack();
    expect(back).toHaveBeenCalledTimes(2);
  });
});
