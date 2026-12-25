import { describe, expect, it } from "vitest";
import { stillWished, wishFor } from "#src/questify/wishes.ts";

describe("what a player still wants of what they asked for", () => {
  it("is all of it as long as nothing newer was asked for, and nothing of it for anybody else", () => {
    const wish = wishFor("sara", { frameId: "dune", titleId: null });
    expect(stillWished(wish, "sara")).toEqual({ frameId: "dune", titleId: null });
    expect(stillWished(wish, "omar")).toEqual({});
    expect(stillWished(wish, undefined)).toEqual({});
  });

  it("is without the places that something newer has taken, also when that is the same thing again", () => {
    const wish = wishFor("sara", { frameId: "dune", titleId: "scout" });
    const again = wishFor("sara", { frameId: "dune" });
    expect(stillWished(wish, "sara")).toEqual({ titleId: "scout" });
    expect(stillWished(again, "sara")).toEqual({ frameId: "dune" });
  });

  it("counts a starter portrait and an earned character as one place", () => {
    const earned = wishFor("sara", { characterId: "oryx" });
    const starter = wishFor("sara", { avatar: "fox" });
    expect(stillWished(earned, "sara")).toEqual({});
    expect(stillWished(starter, "sara")).toEqual({ avatar: "fox" });
  });
});
