import type { HomeKey, MemberMaps } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { doorsOf, emptyPages, homeParts } from "#src/event/home-order.ts";

describe("the order of Home's list", () => {
  it("follows the organizer and leaves out what the town already shows", () => {
    const shown: HomeKey[] = ["links", "countdown", "goal", "card:a", "upNext", "live"];
    expect(homeParts(shown, false)).toEqual(["links", "goal", "card:a", "live"]);
  });

  it("puts the photos before the sponsors, else before the links, else last", () => {
    expect(homeParts(["goal", "sponsors", "links"], true)).toEqual([
      "goal",
      "photos",
      "sponsors",
      "links",
    ]);
    expect(homeParts(["links", "goal", "sponsors"], true)).toEqual([
      "links",
      "goal",
      "photos",
      "sponsors",
    ]);
    expect(homeParts(["links", "goal"], true)).toEqual(["photos", "links", "goal"]);
    expect(homeParts(["goal"], true)).toEqual(["goal", "photos"]);
    expect(homeParts([], true)).toEqual(["photos"]);
  });

  it("shows the first three once where both the podium and the ranking are on", () => {
    expect(homeParts(["ranking", "goal", "podium"], false)).toEqual(["goal", "podium"]);
    expect(homeParts(["ranking", "goal"], false)).toEqual(["ranking", "goal"]);
  });

  it("draws nothing for a Home without blocks", () => {
    expect(homeParts([], false)).toEqual([]);
    expect(homeParts(["countdown"], false)).toEqual([]);
  });
});

describe("the doors to the event's pages", () => {
  it("shows a door only when something stands behind it", () => {
    expect(doorsOf({ agenda: true, maps: true }, [])).toEqual(["agenda", "maps"]);
    expect(doorsOf({ agenda: false, maps: true }, [])).toEqual(["maps"]);
    expect(doorsOf({ agenda: false, maps: false }, [])).toEqual([]);
  });

  it("shows no second door beside a button of the organizer's", () => {
    expect(doorsOf({ agenda: true, maps: true }, [{ kind: "maps" }, { kind: "shop" }])).toEqual([
      "agenda",
    ]);
  });

  it("knows a page as empty only once it has been read", () => {
    expect(emptyPages({ sessions: null, maps: null })).toEqual([]);
    const maps: MemberMaps = { maps: [], here: null };
    expect(emptyPages({ sessions: [], maps: null })).toEqual(["agenda"]);
    expect(emptyPages({ sessions: [], maps })).toEqual(["agenda", "maps"]);
  });
});
