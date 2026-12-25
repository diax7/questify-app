import { describe, expect, it } from "vitest";
import { actOf } from "#src/ui/MenuFinder.tsx";

describe("a key in the menu's search", () => {
  it("opens the first result on Enter, once something is typed", () => {
    expect([actOf("Enter", "quests"), actOf("Enter", "  "), actOf("Enter", "")]).toEqual([
      "open",
      null,
      null,
    ]);
  });

  it("empties the field on the first Escape and leaves the next one to a phone's sheet", () => {
    expect([actOf("Escape", "quests"), actOf("Escape", "")]).toEqual(["empty", null]);
  });

  it("goes into the results on the down arrow, and leaves every other key to the field", () => {
    expect([actOf("ArrowDown", ""), actOf("ArrowUp", "a"), actOf("a", "")]).toEqual([
      "down",
      null,
      null,
    ]);
  });
});
