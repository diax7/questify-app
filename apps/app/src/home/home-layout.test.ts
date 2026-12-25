import {
  DEFAULT_COMPOSED_QUESTIFY_HOME,
  QUESTIFY_HOME_KEYS,
  type ComposedConfig,
} from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  bannerOutcome,
  homeLayoutOf,
  homeParts,
  showsDaily,
  shownParts,
  type PageFacts,
} from "#src/home/home-layout.ts";

const configWith = (blocks: ComposedConfig["questifyHome"]["blocks"]): ComposedConfig =>
  ({ questifyHome: { blocks, banner: [] } }) as unknown as ComposedConfig;

describe("Questify home's layout on the phone (T-713)", () => {
  it("draws the order Home always had until a configuration has been read", () => {
    expect(homeLayoutOf(undefined)).toEqual(DEFAULT_COMPOSED_QUESTIFY_HOME);
    expect(homeLayoutOf(undefined).blocks).toEqual(QUESTIFY_HOME_KEYS);
  });

  it("draws the blocks the configuration lists, in its order", () => {
    const blocks = ["events", "dailyWord", "banner"] as const;
    expect(homeLayoutOf(configWith(blocks)).blocks).toEqual(blocks);
  });

  it("reads the daily games only while one of the two is on the screen", () => {
    expect(showsDaily(QUESTIFY_HOME_KEYS)).toBe(true);
    expect(showsDaily(["events", "dailyWord"])).toBe(true);
    expect(showsDaily(["dailyChallenge"])).toBe(true);
    expect(showsDaily(["events", "streak"])).toBe(false);
    expect(showsDaily([])).toBe(false);
  });
});

describe("what Home draws from its top down", () => {
  it("puts what is about today side by side, and leaves the platform's order alone", () => {
    expect(homeParts(["code", "streak", "dailyChallenge", "dailyWord", "events"])).toEqual([
      { kind: "block", block: "code" },
      { kind: "today", tiles: ["streak", "dailyChallenge", "dailyWord"] },
      { kind: "block", block: "events" },
    ]);
  });

  it("keeps two strips when something stands between them", () => {
    expect(homeParts(["dailyWord", "events", "streak"])).toEqual([
      { kind: "today", tiles: ["dailyWord"] },
      { kind: "block", block: "events" },
      { kind: "today", tiles: ["streak"] },
    ]);
    expect(homeParts([])).toEqual([]);
  });
});

describe("the parts that have something to show", () => {
  const nothing: PageFacts = {
    signedIn: false,
    atGate: false,
    slides: 0,
    notices: 0,
    invitations: 0,
    operator: 0,
    others: 0,
    tiles: [],
  };
  const shown = (page: Partial<PageFacts>) =>
    shownParts(QUESTIFY_HOME_KEYS, { ...nothing, ...page }).map((part) =>
      part.kind === "block" ? part.block : part.tiles.join("+"),
    );

  it("are none for a visitor while Questify has nothing to say", () => {
    expect(shown({})).toEqual([]);
    expect(shown({ slides: 1, notices: 2 })).toEqual(["banner", "notices"]);
  });

  it("are the player's own ones, each only when there is something in it", () => {
    expect(shown({ signedIn: true })).toEqual(["account", "quests"]);
    expect(
      shown({
        signedIn: true,
        atGate: true,
        operator: 1,
        invitations: 1,
        others: 2,
        tiles: ["dailyWord", "streak"],
      }),
    ).toEqual([
      "code",
      "account",
      "operator",
      "invitations",
      "streak+dailyWord",
      "events",
      "quests",
    ]);
  });
});

describe("a tap on a Questify home slide", () => {
  it("opens a web link, host first, and nothing else", () => {
    expect(bannerOutcome({ type: "link", url: "https://questify.example/a?b=1" })).toEqual({
      kind: "link",
      url: "https://questify.example/a?b=1",
      host: "questify.example",
    });
    for (const action of [
      { type: "none" },
      { type: "agenda" },
      { type: "maps" },
      { type: "shop" },
      { type: "quest", questId: "5b0c1e4e-6a53-4f5c-9d51-3a8f4a2f9a10" },
    ] as const) {
      expect(bannerOutcome(action), action.type).toBeNull();
    }
  });
});
