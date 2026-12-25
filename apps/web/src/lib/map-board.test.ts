import { describe, expect, it } from "vitest";
import {
  freeSpot,
  onMap,
  partOf,
  roomForNames,
  stepOf,
  type Named,
  type Spot,
} from "#src/lib/map-board.ts";

describe("places on a map", () => {
  it("are whole thousandths and never off the map", () => {
    expect(onMap({ x: 12.6, y: 1004 })).toEqual({ x: 13, y: 1000 });
    expect(onMap({ x: -3, y: 0.4 })).toEqual({ x: 0, y: 0 });
  });

  it("are the same part of the map however large it is drawn", () => {
    expect(partOf({ x: 100, y: 60 }, { width: 400, height: 300 })).toEqual({ x: 250, y: 200 });
    expect(partOf({ x: 200, y: 120 }, { width: 800, height: 600 })).toEqual({ x: 250, y: 200 });
  });

  it("go one step with an arrow key and five with Shift, up to the edge", () => {
    const at = { x: 500, y: 995 };
    expect(stepOf(at, "ArrowLeft", false)).toEqual({ x: 490, y: 995 });
    expect(stepOf(at, "ArrowRight", true)).toEqual({ x: 550, y: 995 });
    expect(stepOf(at, "ArrowDown", false)).toEqual({ x: 500, y: 1000 });
    expect(stepOf(at, "ArrowUp", true)).toEqual({ x: 500, y: 945 });
    expect(stepOf(at, "Enter", false)).toBeUndefined();
  });

  it("start in the middle, or beside what stands there already", () => {
    const middle = { x: 500, y: 500 };
    expect(freeSpot([])).toEqual(middle);
    expect(freeSpot([{ x: 20, y: 20 }])).toEqual(middle);
    const taken: Spot[] = [];
    for (let count = 0; count < 30; count += 1) {
      taken.push(freeSpot(taken));
    }
    const apart = taken.flatMap((one, at) =>
      taken.slice(at + 1).map((other) => Math.hypot(one.x - other.x, one.y - other.y)),
    );
    expect(Math.min(...apart)).toBeGreaterThan(60);
  });

  it("stay on a map that is full", () => {
    const full = Array.from({ length: 400 }, (_, at) => ({ x: (at % 20) * 50, y: at * 2.5 }));
    expect(freeSpot(full)).toEqual({ x: 500, y: 500 });
  });
});

/** A round sign with a name of a hundred pixels, on a map of a thousand each way. */
const named = (id: string, x: number, y: number): Named => ({
  id,
  at: { x, y },
  reach: { side: 20, above: 20, below: 20 },
  width: 100,
  height: 20,
});
const sidesOf = (...pins: readonly Named[]) =>
  Object.fromEntries(roomForNames(pins, { width: 1000, height: 1000 }));

describe("the names on a map", () => {
  it("stand under their pin, and over it at the lower edge", () => {
    expect(sidesOf(named("high", 500, 200), named("low", 500, 970))).toEqual({
      high: "under",
      low: "over",
    });
  });

  it("never cover another pin or another name, and the first in the list chooses first", () => {
    expect(sidesOf(named("a", 500, 500), named("b", 500, 545))).toEqual({ a: "over", b: "under" });
    const crowd = [named("a", 500, 500), named("b", 560, 500), named("c", 530, 458)];
    expect(sidesOf(...crowd)).toEqual({ a: "under", c: "over" });
  });

  it("move along their pin at an edge, so they stay on the map", () => {
    expect(sidesOf(named("edge", 10, 500), named("near", 90, 500))).toEqual({
      edge: "under",
      near: "over",
    });
    expect(sidesOf(named("edge", 990, 500))).toEqual({ edge: "under" });
  });

  it("wait for somebody to point at the pin where there is no room for them", () => {
    const crowd = ["a", "b", "c"].map((id) => named(id, 500, 500));
    expect(sidesOf(...crowd)).toEqual({ a: "under", b: "over" });
    expect(sidesOf({ ...named("wide", 500, 500), width: 1200 })).toEqual({});
  });

  it("always show for the pin somebody has chosen, on the side that is on the map", () => {
    const low = { ...named("low", 500, 990), always: true };
    expect(sidesOf(low, named("above", 500, 950))).toEqual({ low: "over", above: "over" });
    const crowd = ["a", "b"].map((id) => named(id, 500, 500));
    expect(sidesOf(...crowd, { ...named("chosen", 500, 500), always: true })).toEqual({
      a: "under",
      b: "over",
      chosen: "under",
    });
  });
});
