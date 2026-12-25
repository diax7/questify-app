import { describe, expect, it } from "vitest";
import { boxAt, covers, crowds, type Box, type Group } from "#src/places/board.ts";
import { givesOf, isSmall, layOut, reachOf, TOUCH } from "#src/places/lay-out.ts";
import type { Spot, SpotQuest } from "#src/places/spots.ts";

/** A map at 320 points wide: the paper is 288 by 216 there. */
const PICTURE: Box = { x: 0, y: 0, width: 288, height: 216 };
const view = {
  look: "open",
  lit: false,
  title: "",
  points: "+60",
  mark: null,
  said: "",
} as const;
const quest = (id: string, over: Partial<SpotQuest["view"]> = {}): SpotQuest => ({
  id,
  type: "enter_code",
  view: { ...view, ...over },
  facts: null,
  free: true,
  ended: false,
});
const spot = (id: string, x: number, y: number, over: Partial<Spot> = {}): Spot => ({
  id,
  kind: "place",
  x,
  y,
  name: id,
  details: "",
  here: false,
  quest: null,
  next: false,
  place: "",
  goal: false,
  face: {},
  desk: false,
  ...over,
});
const stop = (id: string, x: number, y: number, over: Partial<Spot> = {}): Spot =>
  spot(id, x, y, { kind: "quest", quest: quest(id), ...over });
const lay = (spots: readonly Spot[], zoom = 1, chosen?: string) =>
  layOut(spots, { chosen, picture: PICTURE, zoom, here: "You are here" });
const keys = (spots: readonly Spot[], zoom = 1, chosen?: string) =>
  lay(spots, zoom, chosen).groups.map(({ key }) => key);

const standing = ({ items: [first, ...more], at }: Group<Spot>) => ({
  at,
  touch: more.length === 0 && first?.quest !== null ? TOUCH.head : TOUCH.sign,
});

const next = stop("next", 500, 500, { next: true, place: "Falcon tent" });
/** Quests and places all around the next stop, as in a crowded souk. */
const crowd = [
  stop("one", 520, 510),
  stop("two", 480, 490),
  spot("tent", 500, 540, { goal: true }),
  spot("well", 540, 480),
  spot("gate", 120, 800),
];

describe("the next stop on a small map", () => {
  it("is never in a ring, stays on its point and keeps what it gives", () => {
    const { groups } = lay([next, ...crowd]);
    const own = groups.find(({ key }) => key === "next");
    expect(own?.at).toEqual({ x: 144, y: 108 });
    expect(own?.reach).toEqual(reachOf(next, false));
    expect(next.quest === null ? null : givesOf(next.quest)).toBe("+60");
  });

  it("is not made small on a map with many pins", () => {
    expect(isSmall(next, 60)).toBe(false);
    expect(isSmall(crowd[0] ?? next, 60)).toBe(true);
    expect(isSmall(crowd[0] ?? next, 24)).toBe(false);
  });

  it("is not crowded by what stands around it", () => {
    const { groups } = lay([next, ...crowd]);
    const own = { at: { x: 144, y: 108 }, touch: TOUCH.head };
    for (const group of groups)
      if (group.key !== "next") {
        expect(crowds({ ...own, clear: true }, standing(group))).toBe(false);
      }
  });

  it("has the name of its place lettered before all others", () => {
    const { letters } = lay([next, ...crowd]);
    expect(letters[0]).toMatchObject({ id: "next", name: "Falcon tent" });
    const far = [
      next,
      spot("tent", 200, 200, { goal: true, name: "Falcon tent" }),
      ...crowd.slice(3),
    ];
    expect(
      lay(far)
        .letters.map(({ id }) => id)
        .slice(0, 1),
    ).toEqual(["tent"]);
    expect(
      lay(far, 1, "gate")
        .letters.map(({ id }) => id)
        .slice(0, 2),
    ).toEqual(["tent", "gate"]);
  });

  it("stands for the sign of its own place while both would be under one finger", () => {
    expect(keys([next, ...crowd]).join("+")).not.toContain("tent");
    expect(keys([next, ...crowd], 1, "tent")).toContain("tent");
    expect(keys([next, spot("tent", 500, 540, { goal: true, here: true })])).toContain("tent");
    // 8.6 points on the small paper are 35 four times closer.
    expect(keys([next, spot("tent", 500, 700, { goal: true })])).toContain("tent");
  });
});

describe("neighbours", () => {
  it("are one ring from afar, and come apart on a closer look", () => {
    const near = [stop("a", 300, 300), stop("b", 380, 300)];
    expect(keys(near)).toEqual(["a+b"]);
    expect(keys(near, 2.5)).toEqual(["a", "b"]);
  });

  it("are apart when a finger can tell them apart", () => {
    expect(keys([stop("a", 100, 300), stop("b", 300, 300)])).toEqual(["a", "b"]);
  });
});

describe("the names", () => {
  it("cover no pin, no ring and not where the player is", () => {
    const here = spot("fire", 760, 300, { here: true });
    const { groups, letters } = lay([next, ...crowd, here]);
    expect(letters.length).toBeGreaterThan(1);
    for (const { box } of letters)
      for (const { at, reach } of groups) expect(covers(box, boxAt(at, reach))).toBe(0);
  });

  it("are not lettered for a ring", () => {
    const { letters } = lay([spot("a", 300, 300), spot("b", 320, 300)]);
    expect(letters).toEqual([]);
  });
});
