import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useAgain } from "#src/art/use-again.ts";
import { runHook } from "#src/testing/run-hook.ts";

const back = vi.hoisted(() => new Set<() => void>());
vi.mock("#src/api/reach.ts", () => ({
  reach: {
    onReturn: (listener: () => void) => {
      back.add(listener);
      return () => back.delete(listener);
    },
  },
}));
vi.mock("#src/motion/timing.ts", () => ({ beat: { bones: 6000 } }));
vi.mock("#src/platform/current.ts", () => ({ platform: "web" }));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("asks for a picture again as soon as the connection is back", async () => {
  const picture = await runHook(() => useAgain());
  await picture.does(() => picture.now().onError?.());
  expect(picture.now().key).toBe(0);
  await picture.does(() => back.forEach((listener) => listener()));
  expect([picture.now().key, back.size]).toEqual([1, 0]);
  await picture.leaves();
});

it("asks again by itself, and later each time", async () => {
  const picture = await runHook(() => useAgain());
  await picture.does(() => picture.now().onError?.());
  await picture.does(() => vi.advanceTimersByTime(6000));
  expect(picture.now().key).toBe(1);
  await picture.does(() => picture.now().onError?.());
  await picture.does(() => vi.advanceTimersByTime(6000));
  expect(picture.now().key).toBe(1);
  await picture.does(() => vi.advanceTimersByTime(6000));
  expect(picture.now().key).toBe(2);
  await picture.does(() => picture.now().onError?.());
  await picture.leaves();
  expect([vi.getTimerCount(), back.size]).toEqual([0, 0]);
});
