import { beforeEach, describe, expect, it } from "vitest";
import { balanceOf, emptyPurses, noteBalance } from "#src/event/purse.ts";

describe("the balance every tab shows", () => {
  beforeEach(emptyPurses);

  it("is unknown until an answer says it, and belongs to one event", () => {
    expect(balanceOf("a")).toBeNull();
    noteBalance("a", 120);
    expect([balanceOf("a"), balanceOf("b")]).toEqual([120, null]);
  });

  it("goes away when the shop closes and when the player signs out", () => {
    noteBalance("a", 120);
    noteBalance("b", 5);
    noteBalance("a", null);
    expect(balanceOf("a")).toBeNull();
    emptyPurses();
    expect(balanceOf("b")).toBeNull();
  });

  it("keeps an empty purse apart from an unknown one", () => {
    noteBalance("a", 0);
    expect(balanceOf("a")).toBe(0);
  });
});
