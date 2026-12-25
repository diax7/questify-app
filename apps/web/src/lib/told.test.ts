import { describe, expect, it } from "vitest";
import { drawnOf, sideOf, toldAlone, toldOf } from "#src/lib/told.ts";

describe("a count on the paper", () => {
  it("is told as it is, unless it stands for one to four people", () => {
    expect(toldOf([40, 5, 0])).toEqual([40, 5, 0]);
    expect(toldOf([40, 4, 1, 0])).toEqual([40, "fewer", "fewer", 0]);
    expect([0, 1, 4, 5].map(toldAlone)).toEqual([0, "fewer", "fewer", 5]);
  });

  it("never gives a small one away beside its total, and never calls the other one small", () => {
    // 40, 20 and "fewer than 5" beside 63 in all would say 3.
    expect(toldOf([40, 20, 3])).toEqual([40, "more", "fewer"]);
  });

  it("that is not told is on one side of five", () => {
    expect([1, 4, 5, 900].map(sideOf)).toEqual(["fewer", "fewer", "more", "more"]);
  });

  it("is only drawn when it is told", () => {
    expect(toldOf([40, 20, 3, 0]).map(drawnOf)).toEqual([40, null, null, 0]);
  });
});
