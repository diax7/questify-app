import { describe, expect, it } from "vitest";
import { GAP, onPage, souvenirGrid } from "#src/story/souvenir-grid.ts";

const one = (id: string, kind: "frame" | "character" | "title") => ({
  item: { id, kind, name: { ar: id, en: id }, visualKey: null },
});

describe("onPage", () => {
  it("shows six at most, and what has a picture before the titles on their plates", () => {
    const all = [
      one("a", "title"),
      one("b", "frame"),
      one("c", "title"),
      one("d", "character"),
      one("e", "frame"),
      one("f", "frame"),
      one("g", "character"),
    ];
    expect(onPage(all).map(({ item }) => item.id)).toEqual(["b", "d", "e", "f", "a", "c"]);
  });
});

describe("souvenirGrid", () => {
  const SMALL = 272;

  it("shows one alone and large", () => {
    expect(souvenirGrid(["character"], SMALL)).toMatchObject({ size: 148, column: 260 });
  });

  it("never makes a row wider than the page, with room for a plate as wide as two", () => {
    for (const width of [SMALL, 342, 512])
      for (let count = 2; count <= 6; count += 1) {
        const { size, column, plate } = souvenirGrid(Array(count).fill("frame"), width);
        const across = count === 2 || count === 4 ? 2 : 3;
        expect(across * column + (across - 1) * GAP).toBeLessThanOrEqual(width);
        expect(plate).toBeLessThanOrEqual(width);
        expect(size).toBeLessThanOrEqual(column);
      }
  });

  it("counts a title as two, so a page with one fills its rows", () => {
    // Four pictures and a plate are six places: two rows of three.
    const { column } = souvenirGrid(["frame", "frame", "frame", "character", "title"], SMALL);
    expect(column).toBe(Math.floor((SMALL - 2 * GAP) / 3));
  });
});
