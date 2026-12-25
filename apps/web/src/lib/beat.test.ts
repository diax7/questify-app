import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startBeat } from "#src/lib/beat.ts";

/** A tab that can be hidden and shown. */
class Tab extends EventTarget {
  visibilityState: DocumentVisibilityState = "visible";
  turn(to: DocumentVisibilityState) {
    this.visibilityState = to;
    this.dispatchEvent(new Event("visibilitychange"));
  }
}

const EVERY = 60_000;

function started() {
  const tab = new Tab();
  const network = new EventTarget();
  const tick = vi.fn();
  const stop = startBeat(tick, EVERY, tab as unknown as Document, network as unknown as Window);
  return { tab, network, tick, stop };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("startBeat", () => {
  it("ticks once every time while the page is looked at", () => {
    const { tick } = started();
    vi.advanceTimersByTime(EVERY * 3);
    expect(tick).toHaveBeenCalledTimes(3);
  });

  it("is silent in a hidden tab, and ticks at once when the tab is shown again", () => {
    const { tab, tick } = started();
    tab.turn("hidden");
    vi.advanceTimersByTime(EVERY * 5);
    expect(tick).not.toHaveBeenCalled();
    tab.turn("visible");
    expect(tick).toHaveBeenCalledTimes(1);
  });

  it("does not ask again for someone who only glances at another tab", () => {
    const { tab, tick } = started();
    for (let glance = 0; glance < 5; glance += 1) {
      tab.turn("hidden");
      vi.advanceTimersByTime(1_000);
      tab.turn("visible");
    }
    expect(tick).not.toHaveBeenCalled();
  });

  it("ticks when the network comes back, and stops when it is told to", () => {
    const { network, tick, stop } = started();
    vi.advanceTimersByTime(20_000);
    network.dispatchEvent(new Event("online"));
    expect(tick).toHaveBeenCalledTimes(1);
    stop();
    network.dispatchEvent(new Event("online"));
    vi.advanceTimersByTime(EVERY * 2);
    expect(tick).toHaveBeenCalledTimes(1);
  });
});
