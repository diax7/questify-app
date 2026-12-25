import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createReach } from "#src/api/reach.ts";
import { BACK_MS, createSignal, type Signal } from "#src/api/signal.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function strip() {
  const reach = createReach();
  const signal = createSignal(reach);
  const seen: Signal[] = [];
  signal.subscribe(() => seen.push(signal.value()));
  return { reach, signal, seen };
}

describe("the strip about the connection", () => {
  it("says nothing for one lost call, then that it is lost, then for a moment that it is back", () => {
    const { reach, signal, seen } = strip();
    reach.report(false);
    reach.report(true);
    expect(seen).toEqual([]);
    reach.report(false);
    reach.report(false);
    expect(signal.value()).toBe("lost");
    reach.report(true);
    expect(signal.value()).toBe("back");
    vi.advanceTimersByTime(BACK_MS - 1);
    expect(signal.value()).toBe("back");
    vi.advanceTimersByTime(1);
    expect(seen).toEqual(["lost", "back", undefined]);
  });

  it("stays on lost when the connection goes again while it says back", () => {
    const { reach, signal } = strip();
    reach.report(false);
    reach.report(false);
    reach.report(true);
    expect(signal.value()).toBe("back");
    reach.network(false);
    vi.advanceTimersByTime(BACK_MS * 2);
    expect(signal.value()).toBe("lost");
  });
});
