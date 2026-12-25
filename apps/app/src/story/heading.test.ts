import { describe, expect, it } from "vitest";
import { headingIn } from "#src/story/heading.ts";

const LONG = "المركز الثاني عشر بعد المئة";

describe("headingIn", () => {
  it("is as large as it gets for a short line, and a little smaller in a narrow window", () => {
    expect(headingIn(390, "You won!", 1)).toEqual({ fontSize: 38, lineHeight: 52 });
    expect(headingIn(320, "You won!", 1)).toEqual({ fontSize: 34, lineHeight: 46 });
  });

  it("writes a longer one smaller, on a line of the same height", () => {
    const { fontSize, lineHeight } = headingIn(320, LONG, 1.2);
    expect(fontSize).toBeLessThan(headingIn(320, LONG, 1).fontSize);
    expect(fontSize * 1.2 * 0.47 * Array.from(LONG).length).toBeLessThanOrEqual(320 - 48);
    expect(lineHeight).toBe(headingIn(320, "", 1).lineHeight);
  });
});
