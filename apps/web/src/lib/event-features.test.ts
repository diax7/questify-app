import type { EventLayers } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  FEATURE_GROUPS,
  featureOf,
  offQuestion,
  placeOf,
  switchOf,
  type FeatureName,
} from "#src/lib/event-features.ts";
import { EVENT_PAGES } from "#src/lib/dashboard-nav.ts";
import { FEATURES, SWITCHES } from "#src/lib/event-switches.ts";

const row = (key: string, state: "on" | "off" | "locked", addOn = false) => ({
  key,
  state,
  addOn,
  request: null,
});
const LAYERS: EventLayers = {
  features: [row("bigScreen", "locked", true), row("maps", "off"), row("shop", "on")],
};

describe("the features of an event", () => {
  const listed: readonly FeatureName[] = Object.values(FEATURE_GROUPS).flatMap(({ names }) => [
    ...names,
  ]);

  it("each stand in one list, all but Cheers, which has its switch on the Big screen page", () => {
    const { cheers, ...others } = { ...FEATURES, ...SWITCHES };
    expect(cheers.path).toBe("cheers");
    expect(listed.toSorted()).toEqual(Object.keys(others).toSorted());
    expect(new Set(listed).size).toBe(listed.length);
  });

  it("know their address in the API and what a person has to know first", () => {
    expect(featureOf("shop")).toMatchObject({ path: "features/shop", rule: undefined });
    expect(featureOf("rankingToday")).toMatchObject({
      path: "ranking-today",
      rule: "events.ranking.todayHint",
    });
  });
});

describe("the place of a feature with more to set than on and off", () => {
  it("is a page of the event, named by what stands there", () => {
    const slugs = EVENT_PAGES.map(({ slug }) => `/${slug}`);
    const placed = Object.values(FEATURE_GROUPS)
      .flatMap(({ names }) => [...names])
      .flatMap((name: FeatureName) => placeOf(name, true) ?? []);
    expect(placed.map(({ path }) => path).toSorted()).toEqual([
      "/boosts",
      "/community",
      "/maps",
      "/quests",
      "/rewards",
      "/sessions",
    ]);
    expect(placed.filter(({ path }) => !slugs.includes(path))).toEqual([]);
    expect(placeOf("boosts", true)?.says).toBe("studio.place.schedule");
  });

  it("is there while the feature is off too, unless nothing can be prepared: double points are refused then", () => {
    expect(placeOf("agenda", false)).toEqual(placeOf("agenda", true));
    expect(placeOf("community", false)).toEqual(placeOf("community", true));
    expect(placeOf("boosts", false)).toBeUndefined();
  });

  it("is left out where the switch is all there is", () => {
    expect(placeOf("ranking", true)).toBeUndefined();
    expect(placeOf("helpDesk", true)).toBeUndefined();
  });
});

describe("the switch of a feature", () => {
  it("stands as the server says", () => {
    expect(switchOf(LAYERS, "shop")).toBe(true);
    expect(switchOf(LAYERS, "maps")).toBe(false);
  });

  it("is not there for a feature the platform keeps from this organizer, nor for an add-on", () => {
    expect(switchOf(LAYERS, "polls")).toBeUndefined();
    const sold: EventLayers = { features: [row("maps", "on", true)] };
    expect(switchOf(sold, "maps")).toBeUndefined();
  });
});

describe("what is asked before a feature is turned off", () => {
  it("is nothing before the event starts, where nobody loses anything", () => {
    expect(offQuestion("shop", false)).toBeNull();
  });

  it("is what players lose, while the event runs", () => {
    expect(offQuestion("shop", true)).toEqual(["events.switchOff.body"]);
  });

  it("is always that the goals end, for community goals", () => {
    expect(offQuestion("community", false)).toEqual(["events.community.offWarning"]);
    expect(offQuestion("community", true)).toEqual([
      "events.community.offWarning",
      "events.switchOff.body",
    ]);
  });
});
