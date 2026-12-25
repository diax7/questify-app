import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useLate } from "#src/motion/use-late.ts";
import { runHook } from "#src/testing/run-hook.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("says that something is late once it has stood for so long, and leaves no timer behind", async () => {
  const hook = await runHook(() => useLate(6000));
  await hook.does(() => vi.advanceTimersByTime(5999));
  expect(hook.now()).toBe(false);
  await hook.does(() => vi.advanceTimersByTime(1));
  expect(hook.now()).toBe(true);
  await hook.leaves();
  const other = await runHook(() => useLate(6000));
  await other.leaves();
  expect(vi.getTimerCount()).toBe(0);
});
