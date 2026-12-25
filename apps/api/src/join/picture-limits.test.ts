import { describe, expect, it } from "vitest";
import { PICTURE_LIMITS, createPictureLimits } from "#src/join/picture-limits";

const WINDOW = PICTURE_LIMITS.wrongCodesWindowMs;
/** The start of a window of both lengths, so a test can count the time left. */
const START = WINDOW * 3000;

const clocked = () => {
  const clock = { now: START };
  return { clock, limits: createPictureLimits(() => clock.now) };
};
const missed = (limits: ReturnType<typeof createPictureLimits>, address: string, count: number) => {
  for (let i = 0; i < count; i += 1) {
    limits.missed(address);
  }
};

describe("the picture door's limits", () => {
  it("lets a hall behind one address open 20 pages a second for a minute, then waits for the next one", () => {
    const { clock, limits } = clocked();
    for (let i = 0; i < 20 * 60 * 15; i += 1) {
      expect(limits.take("hall")).toBeUndefined();
    }
    clock.now += 45_000;
    expect(limits.take("hall")).toBe(15);
    expect(limits.take("next door")).toBeUndefined();
    clock.now = START + 59_999;
    expect(limits.take("hall")).toBe(1);
    clock.now = START + 60_000;
    expect(limits.take("hall")).toBeUndefined();
  });

  it("holds an address back after 60 wrong codes, for the rest of the ten minutes and for itself alone", () => {
    const { clock, limits } = clocked();
    missed(limits, "guesser", PICTURE_LIMITS.wrongCodes - 1);
    expect(limits.heldBack("guesser", "ANY1")).toBeUndefined();
    missed(limits, "guesser", 1);
    clock.now += 60_000;
    expect(limits.heldBack("guesser", "ANY1")).toBe(540);
    expect(limits.heldBack("someone else", "ANY1")).toBeUndefined();
    clock.now = START + WINDOW;
    expect(limits.heldBack("guesser", "ANY1")).toBeUndefined();
  });

  it("still knows a code the address opened in this window or the one before, in any case", () => {
    const { clock, limits } = clocked();
    limits.opened("guesser", "Najd1");
    missed(limits, "guesser", PICTURE_LIMITS.wrongCodes);
    expect(limits.heldBack("guesser", "NAJD1")).toBeUndefined();
    expect(limits.heldBack("guesser", "OTHER")).toBe(600);
    clock.now += WINDOW;
    missed(limits, "guesser", PICTURE_LIMITS.wrongCodes);
    expect(limits.heldBack("guesser", "najd1")).toBeUndefined();
    clock.now += WINDOW;
    missed(limits, "guesser", PICTURE_LIMITS.wrongCodes);
    expect(limits.heldBack("guesser", "najd1")).toBe(600);
  });

  it("forgets every opened code after a quiet window", () => {
    const { clock, limits } = clocked();
    limits.opened("guesser", "NAJD1");
    clock.now += WINDOW * 2;
    missed(limits, "guesser", PICTURE_LIMITS.wrongCodes);
    expect(limits.heldBack("guesser", "NAJD1")).toBe(600);
  });

  it("keeps the latest opened codes when a window holds too many", () => {
    const { limits } = clocked();
    limits.opened("early", "NAJD1");
    for (let i = 0; i < 20_000; i += 1) {
      limits.opened(`crowd ${i}`, "NAJD1");
    }
    missed(limits, "early", PICTURE_LIMITS.wrongCodes);
    expect(limits.heldBack("early", "NAJD1")).toBeUndefined();
    for (let i = 0; i < 20_000; i += 1) {
      limits.opened(`second crowd ${i}`, "NAJD1");
    }
    expect(limits.heldBack("early", "NAJD1")).toBe(600);
  });

  it("empties its counts at 20,000 addresses instead of growing", () => {
    const { limits } = clocked();
    missed(limits, "guesser", PICTURE_LIMITS.wrongCodes);
    for (let i = 0; i < 19_998; i += 1) {
      limits.missed(`crowd ${i}`);
    }
    expect(limits.heldBack("guesser", "ANY1")).toBe(600);
    limits.missed("the last one");
    expect(limits.heldBack("guesser", "ANY1")).toBeUndefined();
  });
});
