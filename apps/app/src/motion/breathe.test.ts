import { beforeEach, expect, it, vi } from "vitest";
import { useSwing } from "#src/motion/Breathe.tsx";
import { runHook } from "#src/testing/run-hook.ts";

const phone = vi.hoisted(() => ({ still: false, inFront: true, swings: 0 }));
const motion = vi.hoisted(() => ({
  part: () => ({}),
  loop: (_swing: unknown, { resetBeforeIteration }: { resetBeforeIteration: boolean }) => {
    // Going back to where the value began would be seen as a jump after a rest.
    if (resetBeforeIteration) throw new Error("it jumps");
    return { start: () => (phone.swings += 1), stop: () => (phone.swings -= 1) };
  },
}));
vi.mock("react-native", () => {
  class Value {
    constructor(public at: number) {}
    setValue(to: number) {
      this.at = to;
    }
  }
  const { part, loop } = motion;
  return { Animated: { Value, View: () => null, timing: part, sequence: part, loop } };
});
vi.mock("#src/motion/settings.ts", () => ({
  useReduceMotion: () => phone.still,
  useInFront: () => phone.inFront,
}));
vi.mock("#src/motion/timing.ts", () => ({ beat: {}, ease: {}, nativeDriver: false }));

beforeEach(() => void Object.assign(phone, { still: false, inFront: true, swings: 0 }));

it("rests where it is while another page is in front, and goes on from there", async () => {
  const swing = await runHook(() => useSwing(true));
  const value = swing.now() as unknown as { at: number };
  expect(phone.swings).toBe(1);
  value.at = 0.4;
  phone.inFront = false;
  await swing.draws();
  expect([phone.swings, value.at]).toEqual([0, 0.4]);
  phone.inFront = true;
  await swing.draws();
  expect([phone.swings, value.at]).toEqual([1, 0.4]);
  await swing.leaves();
  expect(phone.swings).toBe(0);
});

it("goes back to its place for good when motion is turned off", async () => {
  const swing = await runHook(() => useSwing(true));
  const value = swing.now() as unknown as { at: number };
  value.at = 0.4;
  phone.still = true;
  await swing.draws();
  expect([phone.swings, value.at]).toEqual([0, 0]);
  await swing.leaves();
});
