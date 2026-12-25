import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOBODY_ANSWERS, newEvening, server } from "#src/testing/operator.ts";
import { answered, refused } from "#src/testing/answers.ts";
import { holdClock, screen } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { reach } from "#src/api/reach.ts";

const { useWaiting } = await import("#src/operator/use-waiting.ts");

const COUNT = /\/inbox\/count$/u;
const count = (total: number) => answered({ total });
const passes = (ms: number) => () => vi.advanceTimersByTimeAsync(ms);
const asked = () => server.sent(COUNT).length;
/** Two calls in a row that got no answer. */
const lose = () => {
  reach.report(false);
  reach.report(false);
};

beforeEach(() => {
  holdClock();
  newEvening();
  reach.report(true);
  server.says = () => count(3);
});
afterEach(async () => {
  // The strip that says "back" takes itself away after a moment.
  await vi.advanceTimersByTimeAsync(5_000);
  vi.useRealTimers();
});

describe("what waits in the Inbox (T-310)", () => {
  it("is read at once, every half minute and on every return, and not from a pocket", async () => {
    const hook = await runHook(() => useWaiting("event"));
    expect(hook.now().waiting).toEqual({ kind: "count", total: 3 });
    server.says = () => count(5);
    await hook.does(passes(30_000));
    expect(hook.now().waiting).toEqual({ kind: "count", total: 5 });
    expect(asked()).toBe(2);
    await hook.does(() => screen.away());
    await hook.does(passes(90_000));
    expect(asked()).toBe(2);
    await hook.does(() => screen.back());
    expect(asked()).toBe(3);
    await hook.leaves();
    await vi.advanceTimersByTimeAsync(90_000);
    expect(asked()).toBe(3);
  });

  it("asks often while nothing gets through, but never again before the last one has ended", async () => {
    const hook = await runHook(() => useWaiting("event"));
    const open: ((answer: typeof NOBODY_ANSWERS) => void)[] = [];
    server.says = () => new Promise((resolve) => open.push(resolve));
    await hook.does(lose);
    await hook.does(passes(3_000));
    expect(asked()).toBe(2);
    // A slow line: eight seconds without a word.
    await hook.does(passes(8_000));
    expect(asked()).toBe(2);
    await hook.does(() => open[0]?.(NOBODY_ANSWERS));
    await hook.does(passes(3_000));
    expect(asked()).toBe(3);
    await hook.does(() => {
      reach.report(true);
      open[1]?.(count(4));
    });
    expect(hook.now().waiting).toEqual({ kind: "count", total: 4 });
    await hook.leaves();
  });

  it("keeps the last number when a read fails, and says so when there never was one", async () => {
    const hook = await runHook(() => useWaiting("event"));
    server.says = () => NOBODY_ANSWERS;
    await hook.does(() => hook.now().refreshWaiting());
    expect(hook.now().waiting).toEqual({ kind: "count", total: 3 });
    await hook.leaves();
    const other = await runHook(() => useWaiting("event"));
    expect(other.now().waiting).toEqual({ kind: "failed" });
    server.says = () => refused(403, "ability_off");
    await other.does(() => other.now().refreshWaiting());
    expect(other.now().waiting).toEqual({ kind: "off" });
    await other.leaves();
  });
});
