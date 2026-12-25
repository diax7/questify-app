import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askUntil } from "#src/trail/ask-until.ts";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("asking again for what did not come", () => {
  it("asks for nothing when it came in time", () => {
    const ask = vi.fn();
    askUntil(() => true, ask, [100, 200]);
    vi.advanceTimersByTime(1_000);
    expect(ask).not.toHaveBeenCalled();
  });

  it("asks after each wait, and stops as soon as it is there", () => {
    let there = false;
    const ask = vi.fn();
    askUntil(() => there, ask, [100, 200, 400]);
    vi.advanceTimersByTime(99);
    expect(ask).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(ask).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(200);
    expect(ask).toHaveBeenCalledTimes(2);
    there = true;
    vi.advanceTimersByTime(10_000);
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("gives up after the last wait, and at once when it is told to stop", () => {
    const ask = vi.fn();
    askUntil(() => false, ask, [100, 200]);
    vi.advanceTimersByTime(10_000);
    expect(ask).toHaveBeenCalledTimes(2);
    askUntil(() => false, ask, [100])();
    vi.advanceTimersByTime(10_000);
    expect(ask).toHaveBeenCalledTimes(2);
  });
});
