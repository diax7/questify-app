import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHEER_MS, useJustLit } from "#src/event/use-just-lit.ts";
import { sounds } from "#src/platform/sound.ts";
import { runHook } from "#src/testing/run-hook.ts";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("the fennec's cheer on the event's Home", () => {
  it("does not come with the first answer, only with a quest that is finished after it", async () => {
    const cue = vi.spyOn(sounds, "cue").mockImplementation(() => undefined);
    let now: { done: number; lit: number } | null = null;
    const hook = await runHook(() => useJustLit(now));
    now = { done: 5, lit: 4 };
    await hook.draws();
    expect([hook.now(), cue.mock.calls]).toEqual([false, []]);
    now = { done: 6, lit: 5 };
    await hook.draws();
    expect([hook.now(), cue.mock.calls]).toEqual([true, [["light"]]]);
    await hook.does(() => vi.advanceTimersByTime(CHEER_MS));
    expect(hook.now()).toBe(false);
    await hook.leaves();
  });

  it("is quiet about a quest that lit no lantern", async () => {
    const cue = vi.spyOn(sounds, "cue").mockImplementation(() => undefined);
    let now = { done: 1, lit: 1 };
    const hook = await runHook(() => useJustLit(now));
    now = { done: 2, lit: 1 };
    await hook.draws();
    expect([hook.now(), cue.mock.calls]).toEqual([true, []]);
    await hook.leaves();
  });
});
