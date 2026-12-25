import {
  BAR_PROTECTED,
  DEFAULT_LAYOUT,
  DEFAULT_LOOKS,
  EMPTY_CONTENT,
  HOME_KEYS,
  INFO_KEYS,
  eventDock,
  validateLayoutRequest,
  type LayoutList,
  type PlayerTab,
} from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  applyTabOrder,
  barPlaces,
  listedHome,
  movableTabs,
  moveAmong,
  moveBy,
  moveInHome,
  moveTo,
  placeAmong,
  positionOf,
  setShown,
} from "#src/lib/layout-editor.ts";

const list = (order: string[], hidden: string[] = []): LayoutList<string> => ({ order, hidden });
const abc = list(["a", "b", "c"]);

describe("moveTo", () => {
  it("puts an item at a place and keeps the others in order", () => {
    expect(moveTo(abc, "c", 0).order).toEqual(["c", "a", "b"]);
    expect(moveTo(abc, "a", 2).order).toEqual(["b", "c", "a"]);
    expect(moveTo(abc, "b", 1).order).toEqual(["a", "b", "c"]);
  });

  it("clamps a place past either end", () => {
    expect(moveTo(abc, "b", -4).order).toEqual(["b", "a", "c"]);
    expect(moveTo(abc, "b", 9).order).toEqual(["a", "c", "b"]);
  });

  it("leaves the list alone for an item it does not hold, and keeps the hidden set", () => {
    expect(moveTo(abc, "z", 0)).toBe(abc);
    expect(moveTo(list(["a", "b"], ["b"]), "b", 0).hidden).toEqual(["b"]);
  });
});

describe("moveBy", () => {
  it("moves one place earlier or later and stops at the ends", () => {
    expect(moveBy(abc, "b", -1).order).toEqual(["b", "a", "c"]);
    expect(moveBy(abc, "b", 1).order).toEqual(["a", "c", "b"]);
    expect(moveBy(abc, "a", -1).order).toEqual(["a", "b", "c"]);
    expect(moveBy(abc, "c", 1).order).toEqual(["a", "b", "c"]);
  });
});

describe("setShown", () => {
  const none = new Set<string>();

  it("hides an item once and shows it again", () => {
    const hidden = setShown(abc, "b", false, none);
    expect(hidden.hidden).toEqual(["b"]);
    expect(setShown(hidden, "b", false, none).hidden).toEqual(["b"]);
    expect(setShown(hidden, "b", true, none).hidden).toEqual([]);
  });

  it("never hides a protected item", () => {
    expect(setShown(abc, "b", false, new Set(["b"])).hidden).toEqual([]);
  });

  it("builds a layout the server accepts, even when asked to hide Home or the scan button", () => {
    let bar: LayoutList<string> = list(["index", "quests", "scan", "rewards", "profile"]);
    for (const key of ["index", "scan", "profile", "rewards"]) {
      bar = setShown(bar, key, false, BAR_PROTECTED as ReadonlySet<string>);
    }
    expect(bar.hidden).toEqual(["rewards"]);
    const home = list([...HOME_KEYS]);
    expect(
      validateLayoutRequest({
        bar,
        home,
        info: list([...INFO_KEYS]),
        content: EMPTY_CONTENT,
        looks: DEFAULT_LOOKS,
      }).ok,
    ).toBe(true);
  });
});

const letters = (key: string) => key !== "b" && key !== "d";

describe("moveAmong", () => {
  const five = list(["a", "b", "c", "d", "e"], ["d"]);

  it("moves among the ones that move, and leaves the others where they are", () => {
    expect(moveAmong(five, "e", 0, letters)).toEqual(list(["e", "b", "a", "d", "c"], ["d"]));
    expect(moveAmong(five, "a", 9, letters).order).toEqual(["c", "b", "e", "d", "a"]);
  });

  it("changes nothing for one that does not move or is not there", () => {
    expect(moveAmong(five, "b", 0, letters)).toEqual(five);
    expect(moveAmong(five, "z", 0, letters)).toEqual(five);
  });
});

describe("placeAmong", () => {
  const rows = ["a", "b", "c", "d", "e"];

  it("counts only the ones that move, before the row an item was put down at", () => {
    expect(placeAmong(rows, "e", 0, letters)).toBe(0);
    expect(placeAmong(rows, "e", 2, letters)).toBe(1);
    expect(placeAmong(rows, "a", 4, letters)).toBe(2);
  });

  it("is where the item was for the row it came from, and behind one that does not move as well as before it", () => {
    for (const key of ["a", "c", "e"]) {
      expect(placeAmong(rows, key, rows.indexOf(key), letters)).toBe(["a", "c", "e"].indexOf(key));
    }
    expect(placeAmong(rows, "e", 3, letters)).toBe(2);
    expect(placeAmong(rows, "e", 4, letters)).toBe(2);
  });
});

describe("the order of Home", () => {
  const { home } = DEFAULT_LAYOUT;
  const onTheTown = home.order.filter((key) => !listedHome(home).includes(key));

  it("offers no handle for what the town shows, and keeps each of them in the whole order", () => {
    expect(onTheTown).toEqual(expect.arrayContaining(["countdown", "upNext"]));
    expect(listedHome(home)).toEqual(expect.arrayContaining(["ranking", "banner"]));
    expect([...listedHome(home), ...onTheTown].toSorted()).toEqual([...home.order].toSorted());
  });

  it("moves a block among the others that move, and never one of the town", () => {
    const last = listedHome(home).at(-1) ?? "banner";
    const moved = moveInHome(home, last, 0);
    expect(listedHome(moved)[0]).toBe(last);
    for (const key of onTheTown) {
      expect(moved.order.indexOf(key), key).toBe(home.order.indexOf(key));
      expect(moveInHome(home, key, 3), key).toEqual(home);
    }
  });
});

describe("positionOf", () => {
  it("counts from one", () => {
    expect(positionOf(abc, "a")).toBe(1);
    expect(positionOf(moveTo(abc, "a", 2), "a")).toBe(3);
  });
});

it("moves only destinations, leaving both fixed slots in the saved contract intact", () => {
  const bar: LayoutList<PlayerTab> = {
    order: ["profile", "index", "scan", "quests", "rewards"],
    hidden: ["quests"],
  };
  const shown = movableTabs(bar);
  expect(shown.order).toEqual(["index", "quests", "rewards"]);
  expect(applyTabOrder(bar, shown)).toEqual(bar);
  const moved = moveBy(shown, "rewards", -1);
  expect(applyTabOrder(bar, moved)).toEqual({
    order: ["profile", "index", "scan", "rewards", "quests"],
    hidden: ["quests"],
  });
  expect(applyTabOrder(bar, { ...moved, hidden: ["scan", "profile"] }).hidden).toEqual([]);
});

const all = () => true;
const without = (off: string) => (key: string) => key !== off;
const bar = (order: PlayerTab[], hidden: PlayerTab[] = []): LayoutList<PlayerTab> => ({
  order,
  hidden,
});

describe("the places of the bar", () => {
  const usual = DEFAULT_LAYOUT.bar;

  it("are the ones the app draws, in its order: Scan in the middle, the map beside the quests", () => {
    expect(barPlaces(all, usual)).toEqual(["index", "quests", "scan", "map", "rewards"]);
    const turned = bar(["rewards", "quests", "scan", "index", "profile"]);
    expect(barPlaces(all, turned)).toEqual(["rewards", "quests", "scan", "map", "index"]);
    expect(barPlaces(all, turned)).toEqual(eventDock(all, turned.order));
  });

  it("keep what the bar does not draw now behind the page it follows, the first one first", () => {
    const hidden = bar([...usual.order], ["rewards"]);
    expect(barPlaces(all, hidden)).toEqual(["index", "quests", "scan", "map", "rewards"]);
    const first = bar(["rewards", "index", "quests", "scan", "profile"], ["rewards"]);
    expect(barPlaces(all, first)).toEqual(["rewards", "index", "quests", "scan", "map"]);
    expect(barPlaces(without("shop"), usual)).toEqual(barPlaces(all, usual));
    // Scan stands where the map would: the map keeps its side of it, so its row does not jump when it is switched.
    expect(barPlaces(without("maps"), usual)).toEqual(barPlaces(all, usual));
    expect(barPlaces(() => false, usual)).toEqual(["index", "scan", "quests", "map", "rewards"]);
  });
});
