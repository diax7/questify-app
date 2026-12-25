import { DEFAULT_COMPOSED_PLAYER_INTRO, MESSAGES } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { STEPS } from "#src/event/town-light.ts";
import {
  CARD_TITLES,
  destinationFor,
  eventRoute,
  firstLight,
  hasLanguageStep,
  hasMoon,
  introCards,
  isDusk,
  isMirrored,
  isTold,
  storyRoute,
  townOf,
  variantFromParams,
  type IntroVariant,
} from "#src/onboarding/intro-flow.ts";

const FIRST: IntroVariant = { kind: "first" };
const REPLAY: IntroVariant = { kind: "replay" };
const JOINED: IntroVariant = { kind: "joined", eventId: "evt_1" };
const SHIPPED = DEFAULT_COMPOSED_PLAYER_INTRO.cards;

describe("the story cards", () => {
  it("are four, in the order of FR-1798, on the first launch and on a replay", () => {
    for (const variant of [FIRST, REPLAY])
      expect(introCards(variant, SHIPPED)).toEqual(["join", "quests", "points", "prizes"]);
  });

  it("leave out how to join for a person who has just joined", () => {
    expect(introCards(JOINED, SHIPPED)).toEqual(["quests", "points", "prizes"]);
    expect(introCards(JOINED, ["join"])).toEqual([]);
  });

  it("play in the platform's order, with the cards it left (T-802b, FR-1803)", () => {
    expect(introCards(FIRST, ["prizes", "points", "quests", "join"])).toEqual([
      "prizes",
      "points",
      "quests",
      "join",
    ]);
    expect(introCards(REPLAY, ["points"])).toEqual(["points"]);
    expect(introCards(JOINED, ["prizes", "join", "quests"])).toEqual(["prizes", "quests"]);
  });

  it("each have a title of their own in both languages, with nothing left to fill in", () => {
    const titles = SHIPPED.map((key) => CARD_TITLES[key]);
    expect(new Set(titles).size).toBe(SHIPPED.length);
    for (const title of titles) {
      const { ar, en } = MESSAGES[title];
      expect(ar.trim(), title).not.toBe("");
      expect(en.trim(), title).not.toBe("");
      expect(`${ar}${en}`, title).not.toMatch(/[٠-٩۰-۹{}]/);
    }
  });
});

/** The town's light with every card of a story of `count` cards. */
const lights = (variant: IntroVariant, count: number) =>
  Array.from({ length: count }, (_, card) => townOf(variant, { begins: true, card, count }));

describe("the town of the first minute", () => {
  it("stands at dusk until the story begins, and nowhere else", () => {
    const before = { begins: false, card: undefined, count: 0 };
    const falling = { begins: true, card: undefined, count: 4 };
    expect(townOf(FIRST, before)).toEqual({ lit: 0, night: 0.26 });
    expect(townOf(FIRST, falling)).toEqual({ lit: 0, night: 0.84 });
    expect(townOf(JOINED, before)).toEqual(townOf(FIRST, falling));
    expect([FIRST, REPLAY, JOINED].map((variant) => isDusk(variant, false))).toEqual([
      true,
      false,
      false,
    ]);
    expect(isDusk(FIRST, true)).toBe(false);
  });

  it("appears by day around the lantern of the splash screen, and at night where the story begins at once", () => {
    expect(firstLight(FIRST)).toBeUndefined();
    for (const variant of [REPLAY, JOINED])
      expect(firstLight(variant)).toEqual({ lit: 0, night: 0.84 });
  });

  it("lights two of its eight lanterns with every one of four cards", () => {
    // The first step of the light has two lanterns, so the lanterns are one more than the steps.
    expect(lights(FIRST, 4).map(({ lit }) => lit + 1)).toEqual([2, 4, 6, 8]);
  });

  it("begins with the lanterns a join has lit, and is full of light at the end", () => {
    expect(lights(JOINED, 3).map(({ lit }) => lit + 1)).toEqual([4, 6, 8]);
  });

  it("only ever gets lighter, and the last card lights the gate however many cards there are", () => {
    for (const variant of [FIRST, REPLAY, JOINED])
      for (const count of [1, 2, 3, 4]) {
        const all = lights(variant, count);
        const lit = all.map((light) => light.lit);
        expect(lit).toEqual(lit.toSorted((a, b) => a - b));
        expect(all.at(-1)).toEqual({ lit: STEPS, night: 1 });
        // Words stand on it: with a card it is always night.
        for (const { night } of all) expect(night).toBeGreaterThan(0.8);
      }
  });
});

describe("the side of the moon", () => {
  it("is across from Skip in both languages", () => {
    for (const variant of [FIRST, REPLAY]) {
      expect(isMirrored(variant, true)).toBe(false);
      expect(isMirrored(variant, false)).toBe(true);
    }
  });

  it("is the one of the event's own page after a join, where there is no Skip", () => {
    for (const rtl of [true, false]) expect(isMirrored(JOINED, rtl)).toBe(false);
  });

  it("is dark as soon as the button that holds the story stands there", () => {
    for (const variant of [FIRST, REPLAY])
      for (const rtl of [true, false]) {
        expect(hasMoon(variant, false, rtl)).toBe(true);
        expect(hasMoon(variant, true, rtl)).toBe(false);
      }
    // After a join the moon hangs at the right, and the button stands there in Arabic only.
    expect(hasMoon(JOINED, true, true)).toBe(false);
    expect(hasMoon(JOINED, true, false)).toBe(true);
  });
});

describe("the language step", () => {
  it("opens the first launch, once", () => {
    expect(hasLanguageStep(FIRST, false)).toBe(true);
    expect(hasLanguageStep(FIRST, true)).toBe(false);
  });

  it("is not part of a replay or of the intro after a join", () => {
    expect(hasLanguageStep(REPLAY, false)).toBe(false);
    expect(hasLanguageStep(JOINED, false)).toBe(false);
  });
});

describe("the first minute", () => {
  it("is told once on a phone: its address alone does not tell it again (FR-1802)", () => {
    expect(isTold(FIRST, "fresh")).toBe(false);
    // The app has started again for the language, and the cards come now.
    expect(isTold(FIRST, "language")).toBe(false);
    expect(isTold(FIRST, "seen")).toBe(true);
  });

  it("is shown again from Settings, and its cards after a join", () => {
    expect(isTold(REPLAY, "seen")).toBe(false);
    expect(isTold(JOINED, "seen")).toBe(false);
  });
});

describe("where each ending leads", () => {
  it("opens Home on Skip, and Explore on Explore events (FR-1799)", () => {
    expect(destinationFor(FIRST, "skip")).toEqual({ replace: "/home" });
    expect(destinationFor(FIRST, "explore")).toEqual({ replace: "/explore" });
  });

  it("opens the scanner over Home, so back never leaves the app", () => {
    expect(destinationFor(FIRST, "scan")).toEqual({ replace: "/home", after: "/join-scan" });
    expect(destinationFor(REPLAY, "scan")).toEqual({ replace: "/home", after: "/join-scan" });
  });

  it("returns a replay's Skip to Settings", () => {
    expect(destinationFor(REPLAY, "skip")).toBe("back");
  });

  it("ends in the event a person has just joined, whatever they press", () => {
    for (const ending of ["skip", "scan", "explore"] as const)
      expect(destinationFor(JOINED, ending)).toEqual({ replace: "/event/evt_1?joined=1" });
  });
});

describe("the routes after a join", () => {
  it("lead into the event, or into a story that knows it", () => {
    expect(eventRoute("evt_1")).toBe("/event/evt_1?joined=1");
    expect(storyRoute("evt_1")).toBe("/intro?event=evt_1");
    expect(variantFromParams({ event: "evt_1" })).toEqual(JOINED);
  });
});

describe("the variant a route asks for", () => {
  it("is the first launch with no params", () => {
    expect(variantFromParams({})).toEqual(FIRST);
  });

  it("is a replay for replay=1, whatever else is there", () => {
    expect(variantFromParams({ replay: "1" })).toEqual(REPLAY);
    expect(variantFromParams({ replay: "1", event: "evt_1" })).toEqual(REPLAY);
    expect(variantFromParams({ replay: "0" })).toEqual(FIRST);
  });

  it("falls back to the first launch for an event id that is not a plain id", () => {
    for (const event of ["", "../home", "a/b", "evt 1", "e?x=1", "x".repeat(65)])
      expect(variantFromParams({ event }), event).toEqual(FIRST);
  });

  it("reads only plain strings (a repeated param arrives as a list)", () => {
    const repeated = ["a", "b"] as unknown as string;
    expect(variantFromParams({ event: repeated })).toEqual(FIRST);
  });
});
