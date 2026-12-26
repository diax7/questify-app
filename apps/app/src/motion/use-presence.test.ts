import { beforeEach, expect, it, vi } from "vitest";
import { usePresence } from "#src/motion/use-presence.ts";
import { runHook } from "#src/testing/run-hook.ts";

const phone = vi.hoisted(() => ({ still: false, runs: [] as (() => void)[] }));
/** Values that go to their end when the test lets a motion run. */
vi.mock("react-native", () => {
  class Value {
    constructor(public at: number) {}
    setValue(to: number) {
      this.at = to;
    }
  }
  const timing = (value: Value, { toValue }: { toValue: number }) => ({
    start: (ended: (how: { finished: boolean }) => void) =>
      phone.runs.push(() => {
        value.setValue(toValue);
        ended({ finished: true });
      }),
    stop: () => undefined,
  });
  return { Animated: { Value, timing } };
});
vi.mock("#src/motion/settings.ts", () => ({ useReduceMotion: () => phone.still }));
vi.mock("#src/motion/timing.ts", () => ({ beat: { arrive: 200 }, ease: {} }));

beforeEach(() => {
  phone.still = false;
  phone.runs.length = 0;
});

const seen = { open: false, ready: false };
const present = () => runHook(() => usePresence(seen.open, { ready: seen.ready }));
const at = ({ value }: ReturnType<typeof usePresence>) => (value as unknown as { at: number }).at;

it("draws a part that opens, and moves it only once it is ready", async () => {
  Object.assign(seen, { open: false, ready: false });
  const hook = await present();
  expect(hook.now().drawn).toBe(false);
  phone.runs.length = 0;
  seen.open = true;
  await hook.draws();
  expect([hook.now().drawn, at(hook.now()), phone.runs.length]).toEqual([true, 0, 0]);
  seen.ready = true;
  await hook.draws();
  await hook.does(() => phone.runs.shift()?.());
  expect(at(hook.now())).toBe(1);
  // It leaves without waiting for anything, and is drawn until it has gone.
  Object.assign(seen, { open: false, ready: false });
  await hook.draws();
  expect(hook.now().drawn).toBe(true);
  await hook.does(() => phone.runs.shift()?.());
  expect([hook.now().drawn, at(hook.now())]).toEqual([false, 0]);
  await hook.leaves();
});

it("is simply there without motion, ready or not", async () => {
  Object.assign(seen, { open: false, ready: false });
  phone.still = true;
  const hook = await present();
  seen.open = true;
  await hook.draws();
  expect([hook.now().drawn, at(hook.now()), phone.runs.length]).toEqual([true, 1, 0]);
  await hook.leaves();
});
