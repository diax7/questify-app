import { afterEach, describe, expect, it, vi } from "vitest";
import { catchUpNow, caughtUp, fellBehind, isUpToDate, onBehind } from "#src/lib/behind.ts";

const LIST = {};
const COUNTS = {};

describe("what a page shows after a change made on it", () => {
  afterEach(() => {
    caughtUp(LIST);
    caughtUp(COUNTS);
  });

  it("is up to date once every read that fell behind has brought its answer", () => {
    fellBehind(LIST, async () => undefined);
    fellBehind(COUNTS, async () => undefined);
    caughtUp(LIST);
    expect(isUpToDate()).toBe(false);
    caughtUp(COUNTS);
    expect(isUpToDate()).toBe(true);
  });

  it("tells whoever waits, and only when something has changed", () => {
    const hear = vi.fn();
    const stop = onBehind(hear);
    fellBehind(LIST, async () => undefined);
    caughtUp(LIST);
    caughtUp(LIST);
    expect(hear).toHaveBeenCalledTimes(2);
    stop();
    fellBehind(LIST, async () => undefined);
    expect(hear).toHaveBeenCalledTimes(2);
  });

  it("reads everything again at once when somebody waits for it", async () => {
    fellBehind(LIST, async () => caughtUp(LIST));
    await expect(catchUpNow()).resolves.toBe(true);
  });

  it("waits for the change on its way, and then for the list it leaves behind", async () => {
    const list = vi.fn(async () => caughtUp(LIST));
    const change = {};
    fellBehind(change, async () => {
      fellBehind(LIST, list);
      caughtUp(change);
    });
    await expect(catchUpNow()).resolves.toBe(true);
    expect(list).toHaveBeenCalledTimes(1);
  });

  it("says so when the answer does not come, instead of asking for ever", async () => {
    vi.useFakeTimers();
    const list = vi.fn(async () => undefined);
    fellBehind(LIST, list);
    const said = catchUpNow();
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(said).resolves.toBe(false);
    expect(list.mock.calls.length).toBeLessThan(6);
    vi.useRealTimers();
  });

  it("gives a server that did not answer at once a moment", async () => {
    vi.useFakeTimers();
    let there = false;
    fellBehind(LIST, async () => {
      if (there) {
        caughtUp(LIST);
      }
    });
    const said = catchUpNow();
    await vi.advanceTimersByTimeAsync(500);
    there = true;
    await vi.advanceTimersByTimeAsync(1_000);
    await expect(said).resolves.toBe(true);
    vi.useRealTimers();
  });

  it("reads once for all who wait", async () => {
    const list = vi.fn(async () => {
      await new Promise((go) => setTimeout(go, 20));
      caughtUp(LIST);
    });
    fellBehind(LIST, list);
    await expect(Promise.all([catchUpNow(), catchUpNow(), catchUpNow()])).resolves.toEqual([
      true,
      true,
      true,
    ]);
    expect(list).toHaveBeenCalledTimes(1);
  });
});
