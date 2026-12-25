import { runHook } from "#src/testing/run-hook.ts";
import { beforeEach, describe, expect, it, vi } from "vitest";

const stage = vi.hoisted(() => {
  /** A number that moves: it holds still at `at` until the test ends its run. */
  class Value {
    ends: ((finished: boolean) => void) | undefined;
    constructor(public at: number) {}
    stop() {
      const { ends } = this;
      this.ends = undefined;
      ends?.(false);
    }
    setValue(at: number) {
      this.stop();
      this.at = at;
    }
    stopAnimation(told: (at: number) => void) {
      this.stop();
      told(this.at);
    }
  }
  const runs: Readonly<{ value: Value; ms: number }>[] = [];
  return { Value, runs };
});
vi.mock("react-native", () => ({
  Animated: {
    Value: stage.Value,
    timing: (value: InstanceType<typeof stage.Value>, { duration }: { duration: number }) => ({
      start: (told: (end: { finished: boolean }) => void) => {
        stage.runs.push({ value, ms: duration });
        value.ends = (finished) => told({ finished });
      },
    }),
  },
}));
vi.mock("expo-router", () => ({ useIsFocused: () => true }));
vi.mock("#src/motion/settings.ts", () => ({ useReduceMotion: () => false }));
vi.mock("#src/motion/timing.ts", () => ({ beat: { story: 2600 }, ease: {}, nativeDriver: false }));
vi.mock("#src/onboarding/use-by-hand.ts", () => ({ useByHand: () => false }));

const { useStory } = await import("#src/onboarding/use-story.ts");

const story = () => runHook(() => useStory(3, true));
/** The card that plays has come to its end, or to some share of its time. */
const running = () => stage.runs.at(-1)?.value;
const ends = () => {
  const value = running();
  const told = value?.ends;
  if (value !== undefined) value.ends = undefined;
  told?.(true);
};
const times = () => stage.runs.map(({ ms }) => ms);

beforeEach(() => {
  stage.runs.length = 0;
});

describe("the first story", () => {
  it("plays its cards one after another and stops at the last one", async () => {
    const page = await story();
    expect(page.now()).toMatchObject({ index: 0, over: false });
    await page.does(ends);
    await page.does(ends);
    expect(page.now()).toMatchObject({ index: 2, last: true, over: false });
    await page.does(ends);
    expect(page.now()).toMatchObject({ index: 2, over: true });
    expect(times()).toEqual([2600, 2600, 2600]);
    await page.leaves();
  });

  it("begins its first card again when a person goes back from it, and goes on", async () => {
    const page = await story();
    const value = running();
    if (value !== undefined) value.at = 0.5;
    await page.does(() => page.now().back());
    expect(page.now()).toMatchObject({ index: 0, paused: false, over: false });
    expect(times()).toEqual([2600, 2600]);
    expect(running()?.ends).toBeTypeOf("function");
    await page.does(ends);
    expect(page.now().index).toBe(1);
    await page.leaves();
  });

  it("waits while a person holds it, and plays what is left of the card", async () => {
    const page = await story();
    const value = running();
    if (value !== undefined) value.at = 0.75;
    await page.does(() => page.now().pause());
    expect(page.now().paused).toBe(true);
    expect(running()?.ends).toBeUndefined();
    await page.does(() => page.now().pause());
    expect(times()).toEqual([2600, 650]);
    await page.leaves();
  });
});
