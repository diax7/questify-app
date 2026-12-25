import { describe, expect, it } from "vitest";
import {
  apartFrom,
  boxAt,
  covers,
  crowds,
  groupsOf,
  letteringOf,
  pictureIn,
  pointOf,
  RING,
  windowOf,
  type Marker,
  type Reach,
} from "#src/places/board.ts";

const DOT: Reach = { side: 14, above: 14, below: 14 };
const dot = (id: string, x: number, y: number): Marker<{ id: string }> => ({
  item: { id },
  at: { x, y },
  reach: DOT,
  touch: DOT,
});
const idsOf = (groups: ReturnType<typeof groupsOf<{ id: string }>>) =>
  groups.map(({ items }) => items.map(({ id }) => id));

describe("the paper", () => {
  it("has the shape of the picture, and a tall or a flat one still a window to look through", () => {
    expect(windowOf({ width: 1600, height: 1200 }, 360, 400)).toEqual({ width: 360, height: 270 });
    expect(windowOf(undefined, 360, 400)).toEqual({ width: 360, height: 270 });
    expect(windowOf({ width: 900, height: 1600 }, 360, 400)).toEqual({ width: 225, height: 400 });
    expect(windowOf({ width: 200, height: 1600 }, 360, 400)).toEqual({ width: 223, height: 400 });
    expect(windowOf({ width: 3000, height: 500 }, 360, 400)).toEqual({ width: 360, height: 202 });
    expect(windowOf({ width: 1600, height: 1200 }, 360, 180).height).toBe(180);
  });

  it("shows the whole picture, and a pin stays on what it points to", () => {
    const flat = pictureIn({ width: 3000, height: 500 }, { width: 360, height: 200 });
    expect(flat).toEqual({ x: 0, y: 70, width: 360, height: 60 });
    expect(pointOf({ x: 500, y: 1000 }, flat)).toEqual({ x: 180, y: 130 });
    expect(pictureIn(undefined, { width: 360, height: 200 })).toEqual({
      x: 0,
      y: 0,
      width: 360,
      height: 200,
    });
  });
});

describe("pins that lie close together", () => {
  it("measures how much one hides of the other", () => {
    const box = boxAt({ x: 50, y: 50 }, DOT);
    expect(box).toEqual({ x: 36, y: 36, width: 28, height: 28 });
    expect(covers(box, box)).toBe(1);
    expect(covers(box, { ...box, x: 64 })).toBe(0);
    expect(covers(box, { ...box, x: 50 })).toBe(0.5);
  });

  it("leaves apart what only touches, and joins what would be hidden", () => {
    expect(idsOf(groupsOf([dot("a", 50, 50), dot("b", 76, 50)]))).toEqual([["a"], ["b"]]);
    const [group] = groupsOf([dot("a", 50, 50), dot("b", 60, 50)]);
    expect(group).toMatchObject({ key: "a+b", at: { x: 55, y: 50 } });
  });

  it("measures with the room a finger needs, not with what is drawn, and a ring is a finger wide", () => {
    const touch: Reach = { side: 23, above: 23, below: 23 };
    const near = [dot("a", 50, 50), dot("b", 80, 50)];
    expect(groupsOf(near)).toHaveLength(2);
    const [ring, ...others] = groupsOf(near.map((marker) => ({ ...marker, touch })));
    expect(others).toEqual([]);
    const { width, height } = boxAt({ x: 0, y: 0 }, ring?.reach ?? DOT);
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
  });

  it("goes on until no ring hides a pin, and keeps every pin once", () => {
    const many = Array.from({ length: 300 }, (_, at) =>
      dot(`p${at}`, (at * 37) % 340, (at * 53) % 250),
    );
    const groups = groupsOf(many);
    expect(idsOf(groups).flat().toSorted()).toEqual(many.map(({ item }) => item.id).toSorted());
    for (const one of groups)
      for (const other of groups)
        if (one !== other)
          expect(covers(boxAt(one.at, one.reach), boxAt(other.at, other.reach))).toBeLessThan(0.25);
  });

  it("never takes a lonely one into a ring, nor moves it: what it crowds steps aside", () => {
    const near = [dot("a", 50, 50), dot("b", 52, 50), dot("c", 54, 50)];
    const [ring, alone] = groupsOf(near, ["b"]);
    expect([ring?.key, alone?.key]).toEqual(["a+c", "b"]);
    expect(alone?.at).toEqual({ x: 52, y: 50 });
    const [one, other] = [ring, alone].map((group) => ({ at: group?.at ?? { x: 0, y: 0 } }));
    if (one === undefined || other === undefined) throw new Error("no groups");
    expect(crowds({ ...one, touch: RING }, { ...other, touch: DOT })).toBe(false);
  });

  it("keeps what stepped aside on the paper, and leaves it where it is when there is no room", () => {
    const near = [dot("a", 4, 4), dot("b", 6, 4)];
    const within = { x: 0, y: 0, width: 200, height: 200 };
    const [a] = groupsOf(near, ["b"], within);
    expect(a?.at.x).toBeGreaterThanOrEqual(0);
    expect(a?.at.y).toBeGreaterThanOrEqual(0);
    expect(a?.at).not.toEqual({ x: 4, y: 4 });
    const [stays] = groupsOf(near, ["b"], { x: 0, y: 0, width: 10, height: 10 });
    expect(stays?.at).toEqual({ x: 4, y: 4 });
  });

  it("knows how close to look for a ring to open, and that some never do", () => {
    const zoom = apartFrom([dot("a", 100, 50), dot("b", 112, 50)], 4);
    expect(zoom).toBeGreaterThan(1.7);
    expect(zoom).toBeLessThan(2.3);
    expect(apartFrom([dot("a", 100, 50), dot("b", 101, 50)], 4)).toBeNull();
  });

  it("keeps pins of the very same spot together however close one looks", () => {
    const [group, ...others] = groupsOf([dot("a", 50, 50), dot("b", 50, 50)]);
    expect(group?.items).toHaveLength(2);
    expect(others).toEqual([]);
  });
});

const named = (id: string, name: string, x: number, y: number) => ({
  id,
  name,
  at: { x, y },
  reach: DOT,
});
const taken = (...markers: { at: { x: number; y: number } }[]) =>
  markers.map(({ at }) => boxAt(at, DOT));

describe("names on the map", () => {
  const within = { x: 0, y: 0, width: 360, height: 270 };
  it("stand under their pin, and over it where something is in the way", () => {
    const gate = named("gate", "Gate", 100, 100);
    expect(letteringOf([gate], taken(gate), within)[0]?.box.y).toBe(115);
    const near = named("near", "Tent", 100, 130);
    const [first, second] = letteringOf([gate, near], taken(gate, near), within);
    expect(first?.box.y).toBeLessThan(100);
    expect(second?.box.y).toBeGreaterThan(130);
  });

  it("take two lines when they are long, and stay away when they are longer or at the edge", () => {
    const long = named("long", "Seven Lamps Coffee", 180, 100);
    expect(letteringOf([long], taken(long), within)[0]?.lines).toBe(2);
    const longest = named("longest", "The great hall of the northern caravan", 180, 100);
    expect(letteringOf([longest], taken(longest), within)).toEqual([]);
    const edge = named("edge", "Falcon tent", 8, 100);
    expect(letteringOf([edge], taken(edge), within)).toEqual([]);
  });

  it("are pushed to one side when they have to be there and a neighbour is in the way", () => {
    const gate = { ...named("gate", "Gate", 100, 100), first: true };
    const near = named("near", "", 122, 130);
    const over = { x: 60, y: 60, width: 80, height: 24 };
    const [name] = letteringOf([gate], [...taken(gate, near), over], within);
    expect(name?.box.y).toBe(115);
    expect(name?.box.x).toBeLessThan(82);
  });

  it("stand beside their pin only when they have to be there", () => {
    const gate = named("gate", "Gate", 100, 100);
    const above = { x: 60, y: 60, width: 80, height: 24 };
    const below = { x: 60, y: 116, width: 80, height: 24 };
    const boxes = [...taken(gate), above, below];
    expect(letteringOf([gate], boxes, within)).toEqual([]);
    const [name] = letteringOf([{ ...gate, first: true }], boxes, within);
    expect(name).toMatchObject({ name: "Gate", box: { x: 116 } });
  });
});
