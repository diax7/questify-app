import { EMPTY_EQUIPMENT, type ProfileItem } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { before, dressed, isWorn, showing, wearing } from "#src/questify/dress.ts";

const item = (id: string, kind: ProfileItem["kind"]): ProfileItem => ({
  id,
  kind,
  name: { ar: id, en: id },
  visualKey: id,
});
const dune = item("dune", "frame");
const star = item("star", "frame");
const guide = item("guide", "title");
const oryx = item("oryx", "character");

describe("putting on what is new", () => {
  it("changes only the place each thing belongs to", () => {
    const worn = { ...EMPTY_EQUIPMENT, frame: dune, title: guide };
    expect(dressed(worn, [oryx])).toEqual({ ...worn, character: oryx });
    expect(dressed(worn, [])).toBe(worn);
    expect(dressed(undefined, [guide])).toEqual({ ...EMPTY_EQUIPMENT, title: guide });
  });

  it("puts on the later of two for the same place, and saves the very look it showed", () => {
    expect(dressed(undefined, [dune, guide, star])).toEqual({
      ...EMPTY_EQUIPMENT,
      frame: star,
      title: guide,
    });
    expect(wearing([dune, guide, star])).toEqual({ frameId: "star", titleId: "guide" });
    expect(wearing([oryx])).toEqual({ characterId: "oryx" });
  });

  it("shows a thing without the name of a title that is worn, and a title in its place", () => {
    const worn = { ...EMPTY_EQUIPMENT, frame: dune, title: guide };
    expect(showing(worn, [star])).toEqual({ ...EMPTY_EQUIPMENT, frame: star });
    expect(showing(worn, [])).toEqual({ ...EMPTY_EQUIPMENT, frame: dune });
    expect(showing({ ...worn, title: null }, [star, guide])).toEqual({ ...worn, frame: star });
    expect(showing(undefined, [oryx])).toEqual({ ...EMPTY_EQUIPMENT, character: oryx });
  });

  it("leaves the place of a new thing free until it comes, and lets a new character come itself", () => {
    const look = { character: oryx, frame: star, title: guide };
    expect(before(look, [star])).toEqual({ ...look, frame: null });
    expect(before(look, [oryx, star, guide])).toEqual({ ...EMPTY_EQUIPMENT, character: oryx });
    expect(before(look, [])).toBe(look);
  });

  it("knows whether they are on", () => {
    expect(isWorn(undefined, [guide])).toBe(false);
    expect(isWorn({ ...EMPTY_EQUIPMENT, title: guide }, [guide])).toBe(true);
    expect(isWorn({ ...EMPTY_EQUIPMENT, title: guide }, [guide, star])).toBe(false);
    expect(isWorn({ ...EMPTY_EQUIPMENT, title: guide, frame: star }, [dune, guide, star])).toBe(
      true,
    );
  });
});
