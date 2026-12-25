import { describe, expect, it } from "vitest";
import { DAY, isDark, lightAt, ROAD, SQUARE, STEPS, townLight } from "#src/event/town-light.ts";

describe("the town a player lights", () => {
  it("is in daylight before the first quest, and when the event has none", () => {
    expect(townLight(0, 14)).toEqual(DAY);
    expect(townLight(0, 0)).toEqual(DAY);
  });

  it("lights a lantern for the first quest, however many there are", () => {
    expect(townLight(1, 200).lit).toBe(1);
  });

  it("keeps the gate dark until every quest is done", () => {
    expect(townLight(13, 14).lit).toBe(STEPS - 1);
    expect(townLight(14, 14)).toEqual({ lit: STEPS, night: 1 });
    expect(townLight(15, 14)).toEqual({ lit: STEPS, night: 1 });
  });

  it("never goes back towards the day as quests are finished", () => {
    const steps = Array.from({ length: 41 }, (_, done) => townLight(done, 40));
    for (const [index, step] of steps.entries()) {
      const before = steps[index - 1] ?? DAY;
      expect(step.lit).toBeGreaterThanOrEqual(before.lit);
      expect(step.night).toBeGreaterThanOrEqual(before.night);
    }
  });

  it("is dusk or night, never the half dark where no word reads well", () => {
    for (let done = 0; done <= 40; done += 1) {
      const { night } = townLight(done, 40);
      expect(night <= 0.45 || night >= 0.8, `${done} of 40`).toBe(true);
    }
    expect([isDark(DAY), isDark(townLight(19, 40)), isDark(townLight(20, 40))]).toEqual([
      false,
      false,
      true,
    ]);
  });

  it("sleeps until the gate opens and is full of light for everyone once the event is over", () => {
    expect(lightAt("before", 0, 14)).toEqual({ lit: 0, night: 1 });
    expect(lightAt("over", 3, 14)).toEqual({ lit: STEPS, night: 1 });
    expect(lightAt("over", 0, 0)).toEqual({ lit: STEPS, night: 1 });
    for (const moment of ["quest", "browse", "between", "all"] as const)
      expect(lightAt(moment, 5, 14)).toEqual(townLight(5, 14));
  });

  it.each([
    ["the road", ROAD],
    ["the square", SQUARE],
  ])("gives every step of %s a lantern inside the picture", (_, lanterns) => {
    expect(new Set(lanterns.map(({ step }) => step)).size).toBe(STEPS);
    for (const { x, y } of lanterns) expect(x > 0 && x < 1 && y > 0 && y < 1).toBe(true);
  });
});
