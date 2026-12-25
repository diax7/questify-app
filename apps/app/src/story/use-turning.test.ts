import { runHook } from "#src/testing/run-hook.ts";
import type { PanResponderCallbacks } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useTurning } from "#src/story/use-turning.ts";

vi.mock("react-native", () => ({
  PanResponder: { create: (config: PanResponderCallbacks) => ({ panHandlers: config }) },
}));
const page = vi.hoisted(() => ({ rtl: false }));
vi.mock("#src/i18n/provider.tsx", () => ({ useI18n: () => page }));

beforeEach(() => {
  // React's own scheduling goes on.
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  page.rtl = false;
});
afterEach(() => vi.useRealTimers());

/** A story of four pages, and a finger or a mouse that goes this far to the side over it. */
async function story(onLeave = vi.fn()) {
  const hook = await runHook(() => useTurning(4, onLeave));
  const drag = (dx: number) => {
    const { onPanResponderRelease } = hook.now().swipe as unknown as PanResponderCallbacks;
    onPanResponderRelease?.({} as never, { dx } as never);
  };
  return { ...hook, drag };
}

describe("the pages of a story", () => {
  it("turn under a finger in the direction a person reads", async () => {
    const { does, drag, now, leaves } = await story();
    await does(() => drag(-80));
    expect(now().index).toBe(1);
    await does(() => drag(80));
    expect(now().index).toBe(0);
    page.rtl = true;
    await leaves();

    const arabic = await story();
    await arabic.does(() => arabic.drag(80));
    expect(arabic.now().index).toBe(1);
    await arabic.leaves();
  });

  it("turn once under a mouse, whose drag ends with a click at the side", async () => {
    const { does, drag, now, leaves } = await story();
    await does(() => {
      drag(-80);
      now().tap(1);
    });
    expect(now().index).toBe(1);
    await does(() => {
      drag(80);
      now().tap(1);
    });
    expect(now().index).toBe(0);
    // The next click is one again.
    await does(() => vi.advanceTimersByTimeAsync(1));
    await does(() => now().tap(1));
    expect(now().index).toBe(1);
    await leaves();
  });

  it("go back one by one with the phone's own Back, and out of the story from the first", async () => {
    const onLeave = vi.fn();
    const { does, now, leaves } = await story(onLeave);
    await does(() => now().turn(1));
    await does(() => now().back());
    expect(now().index).toBe(0);
    expect(onLeave).not.toHaveBeenCalled();
    await does(() => now().back());
    expect(onLeave).toHaveBeenCalledTimes(1);
    await leaves();
  });
});
