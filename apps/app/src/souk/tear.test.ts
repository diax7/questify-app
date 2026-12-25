import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useTear, type Tear } from "#src/souk/tear.ts";
import { runHook } from "#src/testing/run-hook.ts";

const phone = vi.hoisted(() => ({
  still: false as boolean | undefined,
  run: () => ({ start: () => undefined, stop: () => undefined }),
}));
vi.mock("react-native", () => {
  class Value {
    setValue = () => undefined;
  }
  return { Animated: { Value, timing: phone.run, parallel: phone.run } };
});
vi.mock("#src/motion/settings.ts", () => ({ useReduceMotion: () => phone.still }));
vi.mock("#src/motion/timing.ts", () => ({
  beat: { arrive: 100, press: 20, stamp: 30 },
  ease: {},
  nativeDriver: false,
}));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const seen = { tear: "whole" as Tear, stays: false };
const lies = (tear: Tear, stays = false) => {
  Object.assign(seen, { tear, stays });
  return runHook(() => useTear(seen.tear, seen.stays));
};

it("tells what became of a ticket as the seal lands on it, once", async () => {
  phone.still = false;
  const ticket = await lies("whole", true);
  expect(ticket.now().told).toBe(false);
  seen.tear = "tears";
  await ticket.draws();
  await ticket.does(() => vi.advanceTimersByTime(149));
  expect(ticket.now().told).toBe(false);
  await ticket.does(() => vi.advanceTimersByTime(1));
  expect(ticket.now().told).toBe(true);
  seen.tear = "torn";
  await ticket.draws();
  expect(ticket.now().told).toBe(false);
  await ticket.leaves();
});

it("tells it at once without motion: on the lane, where it is torn from the start, and on its open sheet", async () => {
  phone.still = true;
  const lane = await lies("torn", true);
  expect(lane.now().told).toBe(true);
  await lane.leaves();
  const sheet = await lies("whole");
  expect(sheet.now().told).toBe(false);
  seen.tear = "torn";
  await sheet.draws();
  expect(sheet.now().told).toBe(true);
  await sheet.leaves();
});

it("says nothing of a ticket that was used long ago, nor before the phone has said whether things may move", async () => {
  phone.still = true;
  const old = await lies("torn");
  expect(old.now().told).toBe(false);
  await old.leaves();
  phone.still = undefined;
  const early = await lies("torn", true);
  expect(early.now().told).toBe(false);
  await early.leaves();
});
