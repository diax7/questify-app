import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { holdClock, screen } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { reach } from "#src/api/reach.ts";

const { useFresh, usePull, useReturn } = await import("#src/api/use-fresh.ts");

beforeEach(() => {
  holdClock();
  screen.shown();
  reach.report(true);
});
afterEach(() => void vi.useRealTimers());

/** A read that ends when the test says so. */
function reading() {
  const ends: (() => void)[] = [];
  const read = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        ends.push(resolve);
      }),
  );
  return { read, end: () => ends.shift()?.() };
}

describe("useFresh", () => {
  it("reads when the screen opens, gains focus, the app comes back and the connection returns", async () => {
    const read = vi.fn(async () => undefined);
    const hook = await runHook(() => useFresh(read));
    expect(read).toHaveBeenCalledTimes(1);
    await hook.does(screen.covered);
    await hook.does(screen.shown);
    expect(read).toHaveBeenCalledTimes(2);
    await hook.does(screen.away);
    expect(read).toHaveBeenCalledTimes(2);
    await hook.does(screen.back);
    expect(read).toHaveBeenCalledTimes(3);
    await hook.does(() => {
      reach.report(false);
      reach.report(true);
    });
    expect(read).toHaveBeenCalledTimes(4);
    await hook.leaves();
  });

  it("leaves a covered screen alone: it reads when it is looked at again", async () => {
    const read = vi.fn(async () => undefined);
    const hook = await runHook(() => useFresh(read));
    await hook.does(screen.covered);
    await hook.does(() => {
      screen.away();
      screen.back();
      reach.report(false);
      reach.report(true);
    });
    expect(read).toHaveBeenCalledTimes(1);
    await hook.leaves();
  });

  it("never reads twice at once, whoever asks", async () => {
    const { read, end } = reading();
    const hook = await runHook(() => useFresh(read));
    await hook.does(() => {
      void hook.now()();
      reach.report(false);
      reach.report(true);
    });
    expect(read).toHaveBeenCalledTimes(1);
    await hook.does(end);
    await hook.does(() => void hook.now()());
    expect(read).toHaveBeenCalledTimes(2);
    await hook.leaves();
  });

  it("reads at once when the screen shows another thing", async () => {
    const [one, two] = [vi.fn(async () => undefined), vi.fn(async () => undefined)];
    const shown = { read: one };
    const hook = await runHook(() => useFresh(shown.read));
    shown.read = two;
    await hook.draws();
    expect([one.mock.calls.length, two.mock.calls.length]).toEqual([1, 1]);
    await hook.leaves();
  });
});

describe("useReturn", () => {
  it("reads on both returns, also under another screen, and never when it opens", async () => {
    const read = vi.fn();
    const hook = await runHook(() => useReturn(read));
    expect(read).not.toHaveBeenCalled();
    await hook.does(screen.covered);
    await hook.does(screen.back);
    await hook.does(() => {
      reach.report(false);
      reach.report(true);
    });
    expect(read).toHaveBeenCalledTimes(2);
    await hook.leaves();
    screen.back();
    expect(read).toHaveBeenCalledTimes(2);
  });
});

describe("usePull", () => {
  it("turns until the read has ended, also when it failed", async () => {
    const { read, end } = reading();
    const hook = await runHook(() => usePull(read));
    expect(hook.now().pulling).toBe(false);
    await hook.does(() => hook.now().pull());
    expect(hook.now().pulling).toBe(true);
    await hook.does(end);
    expect(hook.now().pulling).toBe(false);
    read.mockRejectedValueOnce(new Error("lost"));
    await hook.does(() => hook.now().pull());
    expect(hook.now().pulling).toBe(false);
    await hook.leaves();
  });
});
