import { expect, it } from "vitest";
import { inPairs } from "#src/marketing/interest-choice.ts";

it("puts the choices two and two, in their order", () => {
  expect(inPairs([1, 2, 3, 4])).toEqual([
    [1, 2],
    [3, 4],
  ]);
  expect(inPairs([1, 2, 3])).toEqual([[1, 2], [3]]);
  expect(inPairs([])).toEqual([]);
});
