import { describe, expect, it } from "vitest";
import { fullness } from "#src/components/fullness.ts";

describe("how full a bar is", () => {
  it("is the share of the goal, inside the bar whatever the numbers say", () => {
    expect([fullness(1, 4), fullness(9, 4), fullness(-2, 4)]).toEqual([0.25, 1, 0]);
  });

  it("is full when there is nothing left to reach", () => {
    expect(fullness(0, 0)).toBe(1);
  });
});
