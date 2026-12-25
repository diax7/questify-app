import { describe, expect, it } from "vitest";
import { GAP, onPage, souvenirGrid } from "#src/story/souvenir-grid.ts";

const one = (id: string, kind: "frame" | "character" | "title") => ({
  item: { id, kind, name: { ar: id, en: id }, visualKey: null },
});

describe("onPage", () => {
  it("shows six at most, the titles on their plates apart from what has a picture", () => {
    const all = [
      one("a", "title"),
      one("b", "frame"),
      one("c", "title"),
      one("d", "character"),
      one("e", "frame"),
      one("f", "frame"),
      one("g", "character"),
    ];
    const { rounds, plates } = onPage(all);
    expect(rounds.map(({ item }) => item.id)).toEqual(["b", "d", "e", "f"]);
    expect(plates.map(({ item }) => item.id)).toEqual(["a", "c"]);
  });
});

const given = (...from: readonly (string | null)[]) => from.map((presentedBy) => ({ presentedBy }));
const none = (count: number) => given(...Array<null>(count).fill(null));

describe("souvenirGrid", () => {
  /** The words' width and the sky under the heading on the smallest phone, on a usual one and on a tablet. */
  const [SMALL, USUAL, TABLET] = [
    { width: 272, high: 219 },
    { width: 342, high: 327 },
    { width: 512, high: 504 },
  ];

  it("shows one alone and large", () => {
    expect(souvenirGrid(none(1), USUAL)).toEqual({ size: 148, column: USUAL.width });
    expect(souvenirGrid(none(0), USUAL).size).toBe(148);
  });

  it("hangs four as two and two, as wide as who gave it needs in one line", () => {
    const { size, column } = souvenirGrid(
      given(null, "Presented by Riwaq Coffee", null, null),
      USUAL,
    );
    expect(size).toBe(92);
    expect(3 * column + 2 * GAP).toBeGreaterThan(USUAL.width);
    expect(column).toBeGreaterThanOrEqual(150);
  });

  it("never makes a row wider than the page, nor a round wider than its column", () => {
    for (const room of [SMALL, USUAL, TABLET])
      for (let count = 2; count <= 6; count += 1) {
        const { size, column } = souvenirGrid(none(count), room);
        const across = count === 2 || count === 4 ? 2 : 3;
        expect(across * column + (across - 1) * GAP).toBeLessThanOrEqual(room.width);
        expect(size).toBeLessThanOrEqual(column);
      }
  });

  it("makes them smaller under a low sky, but never so small that a frame's work is lost", () => {
    const { size } = souvenirGrid(none(4), SMALL);
    expect(size).toBeLessThan(92);
    // Two rows with their names, and the air between them.
    expect(2 * size + 2 * 25 + GAP).toBeLessThanOrEqual(SMALL.high);
    expect(souvenirGrid(none(4), { ...SMALL, high: 60 }).size).toBe(64);
  });

  it("lets them grow on a tablet", () => {
    expect(souvenirGrid(none(4), TABLET).size).toBeGreaterThan(110);
  });
});
