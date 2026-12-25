import { describe, expect, it } from "vitest";
import { steppedOrder } from "#src/lib/maps.ts";

describe("the order of the maps", () => {
  const floors = ["ground", "first", "roof"];

  it("has one of them a place further on or back, as often as it is asked", () => {
    const once = steppedOrder(floors, "ground", 1);
    expect(once).toEqual(["first", "ground", "roof"]);
    expect(steppedOrder(once, "ground", 1)).toEqual(["first", "roof", "ground"]);
    expect(steppedOrder(floors, "roof", -1)).toEqual(["ground", "roof", "first"]);
  });

  it("stays as it is at either end", () => {
    expect(steppedOrder(floors, "ground", -1)).toEqual(floors);
    expect(steppedOrder(floors, "roof", 1)).toEqual(floors);
  });
});
