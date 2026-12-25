import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { holdClock, screen } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { reach } from "#src/api/reach.ts";

const { useRetry } = await import("#src/components/use-retry.ts");

/** Each test has a day of its own: the call that got lost in the one before is long past. */
let day = Date.now();
beforeEach(() => {
  holdClock();
  day += 86_400_000;
  vi.setSystemTime(day);
  screen.back();
  reach.report(true);
  vi.advanceTimersByTime(5_000);
});
afterEach(() => void vi.useRealTimers());

/** Tries that end when the test says so. */
function tries() {
  const ends: (() => void)[] = [];
  const again = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        ends.push(resolve);
      }),
  );
  return { again, end: () => ends.shift()?.() };
}

describe("useRetry", () => {
  it("knows a lost connection from a server that failed", async () => {
    const { again } = tries();
    const answered = await runHook(() => useRetry(again, false));
    expect(answered.now().lost).toBe(false);
    await answered.leaves();
    reach.report(false);
    const cut = await runHook(() => useRetry(again, false));
    expect(cut.now().lost).toBe(true);
    await cut.leaves();
  });

  it("knows it even when another call got through before the screen could say so", async () => {
    reach.report(false);
    reach.report(true);
    const hook = await runHook(() => useRetry(tries().again, false));
    expect(hook.now().lost).toBe(true);
    await hook.leaves();
  });

  it("gives the lost connection as its reason once the whole app has none, until a try has ended", async () => {
    const { again, end } = tries();
    const hook = await runHook(() => useRetry(again, false));
    expect(hook.now().lost).toBe(false);
    await hook.does(() => {
      reach.report(false);
      reach.report(false);
    });
    expect(hook.now().lost).toBe(true);
    // Back again: its own try is on its way, and the page does not change its reason in between.
    await hook.does(() => reach.report(true));
    await hook.does(() => vi.advanceTimersByTime(4_000));
    expect(hook.now()).toMatchObject({ lost: true, waits: true });
    await hook.does(end);
    expect(hook.now()).toMatchObject({ lost: false, waits: false });
    await hook.leaves();
  });

  it("tries at once when the connection returns, and keeps its reason until that try has ended", async () => {
    const { again, end } = tries();
    reach.report(false);
    const hook = await runHook(() => useRetry(again, false));
    await hook.does(() => vi.advanceTimersByTime(60_000));
    expect(again).not.toHaveBeenCalled();
    await hook.does(() => reach.report(true));
    expect(again).toHaveBeenCalledTimes(1);
    expect(hook.now()).toMatchObject({ lost: true, waits: true });
    await hook.does(() => vi.advanceTimersByTime(5_000));
    expect(hook.now()).toMatchObject({ lost: true, waits: true });
    // The try got an answer, and it was no: now the server failed, not the connection.
    await hook.does(end);
    expect(hook.now()).toMatchObject({ lost: false, waits: false });
    await hook.does(() => vi.advanceTimersByTime(60_000));
    expect(again).toHaveBeenCalledTimes(1);
    await hook.leaves();
  });

  it("does not start a second try when the first one is what brought the connection back", async () => {
    const { again } = tries();
    reach.report(false);
    const hook = await runHook(() => useRetry(again, false));
    await hook.does(() => void hook.now().retry());
    await hook.does(() => reach.report(true));
    expect(again).toHaveBeenCalledTimes(1);
    await hook.leaves();
  });

  it("tries about every ten seconds when this read alone is lost, and rests while the app is away", async () => {
    const again = vi.fn(async () => {
      reach.report(false);
      reach.report(true);
    });
    reach.report(false);
    reach.report(true);
    const hook = await runHook(() => useRetry(again, false));
    await hook.does(() => vi.advanceTimersByTime(11_000));
    expect(again).toHaveBeenCalledTimes(1);
    await hook.does(() => vi.advanceTimersByTime(11_000));
    expect(again).toHaveBeenCalledTimes(2);
    await hook.does(screen.away);
    await hook.does(() => vi.advanceTimersByTime(60_000));
    expect(again).toHaveBeenCalledTimes(2);
    await hook.leaves();
  });

  it("follows a read that says itself when it waits, and lives through one that breaks", async () => {
    const read = { busy: false };
    reach.report(false);
    const hook = await runHook(() => useRetry(() => Promise.reject(new Error("no")), read.busy));
    read.busy = true;
    await hook.draws();
    expect(hook.now().waits).toBe(true);
    reach.report(true);
    vi.advanceTimersByTime(5_000);
    read.busy = false;
    await hook.draws();
    expect(hook.now()).toMatchObject({ lost: false, waits: false });
    await hook.does(() => hook.now().retry());
    expect(hook.now().waits).toBe(false);
    await hook.leaves();
  });
});
