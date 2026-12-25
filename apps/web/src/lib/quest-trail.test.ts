import { describe, expect, it } from "vitest";
import {
  SIGNS,
  carried,
  foundOn,
  hoursOf,
  lacksOf,
  moveCalls,
  questsByStage,
  readTrail,
  standingOf,
  standOf,
  stepsOf,
  trailKeys,
  trailQuests,
  trailShows,
  type TrailQuest,
} from "#src/lib/quest-trail.ts";
import type { CategoryView, QuestView } from "#src/lib/quests.ts";
import type { RoomStage } from "#src/lib/room.ts";

const words = (ar: string | null, en: string | null) => ({ ar, en });

const quest = (id: string, change: Partial<QuestView> = {}): QuestView => ({
  id,
  categoryId: "a",
  type: "scan_qr",
  title: words("مهمة", id),
  description: words(null, null),
  points: 10,
  repeatCap: 1,
  opensAt: null,
  closesAt: null,
  visible: true,
  position: 0,
  config: {},
  verification: ["quest_qr"],
  itemId: null,
  place: null,
  pollSentAt: null,
  ...change,
});

const stage = (id: string, quests: readonly QuestView[]): CategoryView => ({
  id,
  name: words(null, `Stage ${id}`),
  position: 0,
  orderMode: "any",
  opensAt: null,
  unlockAfter: null,
  completionBonus: 0,
  refresh: "none",
  hidden: false,
  itemId: null,
  quests: quests.map((one) => ({ ...one, categoryId: id })),
});

const STAGES = [
  stage("a", [quest("a1"), quest("a2")]),
  stage("b", []),
  stage("c", [quest("c1"), quest("c2")]),
];
const KEYS = trailKeys(STAGES);
const on = () => true;
const gamesOff = (feature: string) => feature !== "miniGames";

describe("the answer of the quests", () => {
  it("says whether a quest can ask for a photo", () => {
    const categories = [stage("a", [])];
    expect(readTrail({ categories, focusQuestId: "q", photos: true })).toEqual({
      categories,
      focusQuestId: "q",
      photos: true,
    });
    expect(readTrail({ categories })).toEqual({ categories, focusQuestId: null, photos: false });
  });

  it("is nothing when it is anything else", () => {
    expect(readTrail(null)).toBeUndefined();
    expect(readTrail({ categories: "a" })).toBeUndefined();
  });
});

describe("what a quest lacks", () => {
  it("is nothing for one that is written in both languages", () => {
    expect(lacksOf(quest("q"), on)).toEqual([]);
  });

  it("is a language its title or its description is missing in", () => {
    expect(lacksOf(quest("q", { title: words("مهمة", " ") }), on)).toEqual(["english"]);
    expect(lacksOf(quest("q", { description: words(null, "Go") }), on)).toEqual(["arabic"]);
    expect(
      lacksOf(quest("q", { title: words(null, "Q"), description: words("اذهب", null) }), on),
    ).toEqual(["arabic", "english"]);
  });

  it("is a description where the title alone cannot say what to do", () => {
    expect(lacksOf(quest("q", { type: "challenge" }), on)).toEqual(["description"]);
    expect(lacksOf(quest("q", { type: "submission" }), on)).toEqual(["description"]);
    expect(lacksOf(quest("q", { type: "quiz" }), on)).toEqual([]);
  });

  it("is first of all a kind that is switched off", () => {
    expect(lacksOf(quest("q", { type: "game", title: words(null, "Q") }), gamesOff)).toEqual([
      "off",
      "arabic",
    ]);
    expect(lacksOf(quest("q"), gamesOff)).toEqual([]);
  });
});

const NOW = Date.parse("2030-11-01T10:00:00.000Z");
const trail = (
  quests: readonly QuestView[],
  time: RoomStage = "live",
  featureOn: (feature: string) => boolean = on,
): readonly TrailQuest[] =>
  trailQuests(
    { categories: [stage("a", quests)], focusQuestId: "q" },
    { stage: time, featureOn },
    NOW,
  );

const standing = (change: Partial<QuestView>) => trail([quest("q", change)]).map(standingOf)[0];
const EARLIER = "2030-11-01T09:00:00.000Z";
const LATER = "2030-11-01T11:00:00.000Z";

describe("how a quest stands", () => {
  it("knows its hours from the clock, their edges included", () => {
    const hours = (opensAt: string | null, closesAt: string | null) =>
      hoursOf({ opensAt, closesAt }, NOW);
    const now = new Date(NOW).toISOString();
    expect(hours(null, null)).toBe("open");
    expect(hours(LATER, null)).toBe("before");
    expect(hours(now, LATER)).toBe("open");
    expect(hours(EARLIER, now)).toBe("after");
    expect(hours(null, EARLIER)).toBe("after");
  });

  it("tells what keeps players from it first", () => {
    const half = words(null, "Half");
    expect(standing({})).toBe("open");
    expect(standing({ closesAt: EARLIER })).toBe("after");
    expect(standing({ opensAt: LATER })).toBe("before");
    expect(standing({ title: half, closesAt: EARLIER })).toBe("lacks");
    expect(standing({ paused: true, title: half })).toBe("paused");
    expect(standing({ visible: false, paused: true, title: half })).toBe("hidden");
  });

  it("has a sign only for what is out of the ordinary, and none that means something else", () => {
    expect(Object.keys(SIGNS).toSorted()).toEqual(["before", "hidden", "lacks", "paused"]);
    expect(SIGNS.before).toBe("hourglass");
    // The check mark says that the server counted something, the clock how long something takes.
    expect(Object.values(SIGNS)).not.toContain("check");
    expect(Object.values(SIGNS)).not.toContain("clock");
  });
});

describe("what can be done with a quest", () => {
  const POLL = { type: "vote", config: { live: { choices: "one", minutes: 5 } } } as const;
  const CLOCKED = [
    quest("flash", { flash: true, visible: false }),
    quest("poll", { ...POLL, visible: false }),
    quest("q", { closesAt: EARLIER }),
  ];
  const offered = (time: RoomStage, featureOn: (feature: string) => boolean = on) =>
    trail(CLOCKED, time, featureOn).map(({ first, pins }) => [first, pins]);

  it("is the same before the event as while it runs: a rehearsal tries every feature", () => {
    const all = [
      ["launch", true],
      ["send", true],
      [null, true],
    ];
    expect(offered("before")).toEqual(all);
    expect(offered("live")).toEqual(all);
  });

  it("is nothing once the event is over, and its hours are told no more", () => {
    expect(offered("over")).toEqual([
      [null, false],
      [null, false],
      [null, false],
    ]);
    expect(trail(CLOCKED, "live").map(({ hours }) => hours)).toEqual(["open", "open", "after"]);
    expect(trail(CLOCKED, "over").map(({ hours }) => hours)).toEqual(["open", "open", "open"]);
  });

  it("leaves a flash quest alone while the event has them switched off", () => {
    expect(offered("live", (feature) => feature !== "flashQuests")[0]).toEqual([null, true]);
  });
});

describe("the filters over the trail", () => {
  const list = trail([
    quest("ready"),
    quest("lacking", { title: words(null, "lacking") }),
    quest("hidden", { visible: false }),
    quest("flash", { flash: true, visible: false }),
    quest("poll", { type: "vote", config: { live: { choices: "one", minutes: 5 } } }),
  ]);
  const shown = (show: string) =>
    list.filter((one) => trailShows(show, one)).map(({ quest: { id } }) => id);

  it("show the quests they name", () => {
    expect(shown("all")).toHaveLength(5);
    expect(shown("lacks")).toEqual(["lacking"]);
    expect(shown("hidden")).toEqual(["hidden"]);
    expect(shown("flash")).toEqual(["flash"]);
    expect(shown("poll")).toEqual(["poll"]);
  });

  it("show everything for a filter this page does not know", () => {
    expect(shown("anything")).toHaveLength(5);
  });

  it("find a quest by its title and by its stage", () => {
    const stages = [stage("a", [])];
    expect(foundOn("lack", list, stages).map(({ quest: { id } }) => id)).toEqual(["lacking"]);
    expect(foundOn("stage a", list, stages)).toHaveLength(5);
    expect(foundOn("nothing", list, stages)).toEqual([]);
  });
});

describe("the trail in one line", () => {
  it("holds every stage and, after it, its quests", () => {
    expect(KEYS).toEqual(["stage:a", "a1", "a2", "stage:b", "stage:c", "c1", "c2"]);
    expect([...questsByStage(KEYS)]).toEqual([
      ["a", ["a1", "a2"]],
      ["b", []],
      ["c", ["c1", "c2"]],
    ]);
  });

  it("takes a quest anywhere but above the first stage", () => {
    expect(carried(KEYS, "c2", 1)).toEqual([
      "stage:a",
      "c2",
      "a1",
      "a2",
      "stage:b",
      "stage:c",
      "c1",
    ]);
    expect(carried(KEYS, "a2", 0)[0]).toBe("stage:a");
    expect(carried(KEYS, "a1", 99).at(-1)).toBe("a1");
  });

  it("knows where a quest stands among its stage's", () => {
    expect(standOf(KEYS, "c2")).toEqual({ categoryId: "c", place: 2, of: ["c1", "c2"] });
    expect(standOf(KEYS, "nobody")).toBeUndefined();
  });

  it("knows which way one step leads", () => {
    expect(stepsOf(KEYS, "a1")).toEqual({ at: 1, up: false, down: true });
    expect(stepsOf(KEYS, "c1")).toEqual({ at: 5, up: true, down: true });
    expect(stepsOf(KEYS, "c2")).toEqual({ at: 6, up: true, down: false });
    expect(stepsOf(KEYS, "nobody")).toEqual({ at: -1, up: false, down: false });
  });
});

describe("the calls a move makes", () => {
  it("are none where nothing moved", () => {
    expect(moveCalls(KEYS, KEYS, "a1")).toEqual([]);
    expect(moveCalls(KEYS, KEYS, "nobody")).toEqual([]);
  });

  it("are the stage's new order", () => {
    expect(moveCalls(KEYS, carried(KEYS, "a2", 1), "a2")).toEqual([
      { method: "PUT", path: "/categories/a/quests/order", payload: { ids: ["a2", "a1"] } },
    ]);
  });

  it("are one more when the quest goes into another stage, and not when it goes to its end", () => {
    const into = { method: "PATCH", path: "/quests/a1", payload: { categoryId: "c" } };
    expect(moveCalls(KEYS, carried(KEYS, "a1", 5), "a1")).toEqual([
      into,
      { method: "PUT", path: "/categories/c/quests/order", payload: { ids: ["c1", "a1", "c2"] } },
    ]);
    expect(moveCalls(KEYS, carried(KEYS, "a1", 99), "a1")).toEqual([into]);
  });

  it("puts a quest into an empty stage with one call", () => {
    expect(moveCalls(KEYS, carried(KEYS, "a2", 3), "a2")).toEqual([
      { method: "PATCH", path: "/quests/a2", payload: { categoryId: "b" } },
    ]);
  });
});
