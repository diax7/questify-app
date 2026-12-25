import { describe, expect, it } from "vitest";
import { skyAt } from "#src/home/sky.ts";

const on = (month: number, day: number, hour: number, minute = 0) =>
  skyAt(new Date(2026, month - 1, day, hour, minute));

describe("the sky over the crossroads", () => {
  it("follows the hour of the phone", () => {
    expect(on(12, 24, 0)).toBe("night");
    expect(on(12, 24, 3)).toBe("night");
    expect(on(12, 24, 6, 40)).toBe("dusk");
    expect(on(12, 24, 12)).toBe("day");
    expect(on(12, 24, 17, 10)).toBe("dusk");
    expect(on(12, 24, 20)).toBe("night");
  });

  it("knows that a summer evening is long", () => {
    // In Riyadh the sun sets at about 17:10 in December and 18:40 in June, and rises at 6:35 and 5:05.
    expect(on(6, 21, 17, 10)).toBe("day");
    expect(on(6, 21, 18, 40)).toBe("dusk");
    expect(on(6, 21, 19, 40)).toBe("night");
    expect(on(6, 21, 5, 10)).toBe("dusk");
    expect(on(6, 21, 6, 40)).toBe("day");
  });
});
