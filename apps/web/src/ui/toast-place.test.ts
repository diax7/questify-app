import { describe, expect, it } from "vitest";
import { placeOf } from "#src/ui/toast-place.ts";

describe("where a message is drawn", () => {
  const inDrawer = ["page", "drawer"];

  it("is the dialog on top of the page", () => {
    expect(placeOf(inDrawer, { bad: true, places: inDrawer })).toBe("drawer");
    expect(placeOf(inDrawer, { bad: false, places: ["page"] })).toBe("drawer");
  });

  it("stays under a question that is opened after something went wrong", () => {
    const asking = [...inDrawer, "question"];
    expect(placeOf(asking, { bad: true, places: inDrawer })).toBe("drawer");
    expect(placeOf(asking, { bad: false, places: inDrawer })).toBe("question");
  });

  it("is the place under a dialog that has closed", () => {
    expect(placeOf(["page"], { bad: true, places: inDrawer })).toBe("page");
    expect(placeOf(["page", "next"], { bad: true, places: inDrawer })).toBe("page");
  });

  it("is always one of those that are open", () => {
    expect(placeOf(["page"], { bad: true, places: [] })).toBe("page");
    expect(placeOf([], { bad: true, places: ["page"] })).toBeUndefined();
  });
});
