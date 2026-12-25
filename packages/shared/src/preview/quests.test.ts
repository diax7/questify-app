import { describe, expect, it } from "vitest";
import { playerQuests } from "./quests";
import { sampleOf, type PreviewStanding } from "./sample";
import type { PreviewCategory, PreviewQuest } from "./team";

const EVENT = { startsAt: "2027-01-10T14:00:00.000Z", endsAt: "2027-01-10T20:00:00.000Z" };
const NOW = new Date("2026-12-24T09:00:00.000Z");
/** The event's middle, where "Halfway" stands. */
const MIDDLE = Date.parse("2027-01-10T17:00:00.000Z");
const HOUR = 3_600_000;
const at = (hours: number): string => new Date(MIDDLE + hours * HOUR).toISOString();

const quest = (id: string, change: Partial<PreviewQuest> = {}): PreviewQuest => ({
  id,
  type: "scan_qr",
  title: { ar: null, en: id },
  description: { ar: null, en: null },
  points: 10,
  repeatCap: 1,
  opensAt: null,
  closesAt: null,
  visible: true,
  config: {},
  verification: ["quest_qr"],
  place: null,
  ...change,
});

const category = (
  id: string,
  quests: readonly PreviewQuest[],
  change: Partial<PreviewCategory> = {},
): PreviewCategory => ({
  id,
  name: { ar: null, en: id },
  orderMode: "any",
  opensAt: null,
  unlockAfter: null,
  completionBonus: 0,
  refresh: "none",
  hidden: false,
  quests,
  ...change,
});

const read = (
  categories: readonly PreviewCategory[],
  standing: PreviewStanding = "halfway",
  off: readonly string[] = [],
) => playerQuests(categories, (feature) => !off.includes(feature), sampleOf(EVENT, standing, NOW));

/** The state of every quest by its id. */
const states = (...args: Parameters<typeof read>): Record<string, string> =>
  Object.fromEntries(read(...args).quests.map(({ id, state }) => [id, state]));

describe("the quests a player finds in the list", () => {
  it("are the visible ones of the categories that do not hide", () => {
    const list = [
      category("a", [quest("shown"), quest("draft", { visible: false })]),
      category("b", [quest("secret")], { hidden: true }),
      category("c", [quest("off", { visible: false })]),
    ];
    expect(states(list, "first")).toEqual({ shown: "open" });
    expect(read(list).categories.map(({ id }) => id)).toEqual(["a"]);
  });

  it("leave out a live poll and what the event switched off", () => {
    const list = [
      category("a", [
        quest("vote", { type: "vote" }),
        quest("poll", { type: "vote", config: { live: { choices: "one" } } }),
        quest("game", { type: "game" }),
        quest("share", { type: "share" }),
      ]),
    ];
    expect(Object.keys(states(list))).toEqual(["vote", "game", "share"]);
    expect(Object.keys(states(list, "halfway", ["miniGames", "shareQuests"]))).toEqual(["vote"]);
  });

  it("hold a flash quest only while it runs", () => {
    const flash = (id: string, from: number, to: number) =>
      quest(id, { flash: true, opensAt: at(from), closesAt: at(to) });
    const list = [category("a", [flash("now", -1, 1), flash("over", -2, -1), flash("next", 1, 2)])];
    expect(Object.keys(states(list))).toEqual(["now"]);
    expect(read(list).quests[0]?.flash).toEqual({ closesAt: at(1) });
    expect(states(list, "halfway", ["flashQuests"])).toEqual({});
  });
});

describe("where a quest stands", () => {
  const two = [category("a", [quest("one"), quest("two")])];

  it("follows the player's standing", () => {
    expect(states(two, "before")).toEqual({ one: "not_live", two: "not_live" });
    expect(states(two, "first")).toEqual({ one: "open", two: "open" });
    expect(states(two, "halfway")).toEqual({ one: "done", two: "open" });
    expect(states(two, "done")).toEqual({ one: "done", two: "done" });
    expect(states(two, "after")).toEqual({ one: "done", two: "not_live" });
  });

  it("reads the quest's own window and pause", () => {
    const list = [
      category("a", [
        quest("soon", { opensAt: at(1) }),
        quest("over", { closesAt: at(-1) }),
        quest("paused", { paused: true }),
        quest("open", { opensAt: at(-1), closesAt: at(1) }),
      ]),
    ];
    // Half of the four are behind the player at this standing, so the first two are looked at from the first visit.
    expect(
      states([category("a", [quest("x"), quest("y"), ...(list[0]?.quests ?? []).slice(2)])]),
    ).toMatchObject({
      paused: "paused",
      open: "open",
    });
    const first = sampleOf(EVENT, "first", new Date(MIDDLE));
    const view = playerQuests(list, () => true, first);
    expect(view.quests.map(({ state }) => state)).toEqual(["not_yet", "closed", "paused", "open"]);
  });

  it("waits for its category, for the one before it and for its turn, and says nothing of itself meanwhile", () => {
    const facts = { placeName: { ar: null, en: "Hall 2" }, minutes: 5, difficulty: "easy" };
    const list = [
      category("a", [quest("a1"), quest("a2", facts), quest("a3", facts)], {
        orderMode: "in_order",
      }),
      category("b", [quest("b1", facts)], { unlockAfter: "a" }),
      category("c", [quest("c1", facts)], { opensAt: at(30) }),
    ];
    const view = read(list, "first").quests;
    expect(view.map(({ lock }) => lock)).toEqual([
      null,
      "order_locked",
      "order_locked",
      "category_locked",
      "category_not_started",
    ]);
    expect(view.slice(1).every(({ state }) => state === "locked")).toBe(true);
    expect(view[1]).toMatchObject({ placeName: null, minutes: null, difficulty: null, tip: null });
    // Two of five done: the third is next, with everything its organizer said about it.
    const later = read(list, "halfway").quests;
    expect(later.map(({ state }) => state)).toEqual(["done", "done", "open", "locked", "locked"]);
    expect(later[2]).toMatchObject({ minutes: 5, difficulty: "easy" });
  });

  it("passes over a skipped quest and one that has closed", () => {
    const list = [
      category(
        "a",
        [quest("skipped", { skipped: true }), quest("closed", { closesAt: at(-4) }), quest("turn")],
        { orderMode: "in_order" },
      ),
    ];
    expect(states(list, "first")["turn"]).toBe("open");
    expect(read(list, "first").quests.map(({ skipped }) => skipped)).toEqual([true, false, false]);
  });
});

describe("the next quest", () => {
  it("is the flash quest that ends first, else the first one open", () => {
    const list = [
      category("a", [
        quest("one"),
        quest("two"),
        quest("three"),
        quest("late", { flash: true, opensAt: at(-1), closesAt: at(2) }),
        quest("soon", { flash: true, opensAt: at(-1), closesAt: at(1) }),
      ]),
    ];
    expect(read(list).next?.id).toBe("soon");
    expect(read([category("a", [quest("one"), quest("two")])]).next?.id).toBe("two");
    expect(read([category("a", [quest("one")])], "done").next).toBeUndefined();
  });
});

describe("the points", () => {
  it("are what the quests behind the player paid, each time over, and a finished category's bonus", () => {
    const list = [
      category("a", [quest("one", { points: 5, repeatCap: 3 })], { completionBonus: 20 }),
      category("b", [quest("two", { points: 7 })], { completionBonus: 30 }),
    ];
    expect(read(list, "first")).toMatchObject({ score: 0, total: 72 });
    expect(read(list, "halfway")).toMatchObject({ score: 35, total: 72 });
    expect(read(list, "done")).toMatchObject({ score: 72, total: 72 });
    expect(read(list, "halfway").categories.map(({ bonus }) => bonus.earned)).toEqual([20, 0]);
  });

  it("count a quiz by its questions, never saying what they ask", () => {
    const list = [
      category("a", [
        quest("quiz", {
          type: "quiz",
          points: 10,
          config: {
            questions: [
              { id: "q1", right: "SECRET" },
              { id: "q2", right: "SECRET" },
            ],
          },
        }),
      ]),
    ];
    const [quiz] = read(list, "done").quests;
    expect(quiz).toMatchObject({ points: 10, quizMaxPoints: 20, earned: 20 });
    expect(JSON.stringify(quiz)).not.toContain("SECRET");
  });
});

describe("what only some quests carry", () => {
  it("is sent for its own type and null for the others", () => {
    const list = [
      category("a", [
        quest("passport", { type: "passport", config: { needed: 3 } }),
        quest("meet", { type: "meet", config: { dailyCap: 5 } }),
        quest("game", { type: "game", config: { attempts: 2, game: "catch" } }),
        quest("photo", { type: "submission", config: { accepts: ["photo"], autoApprove: true } }),
        quest("spot", { type: "location", place: { lat: 24.7, lng: 46.7, radiusM: 50 } }),
        quest("scan", { place: { lat: 24.7, lng: 46.7, radiusM: 50 } }),
        quest("code", { type: "enter_code", config: { code: "SECRET" } }),
      ]),
    ];
    const view = read(list, "first").quests;
    const byId = new Map(view.map((item) => [item.id, item]));
    expect(byId.get("passport")?.steps).toEqual({ done: 0, needed: 3 });
    expect(byId.get("meet")?.meet).toEqual({ dailyCap: 5, today: 0 });
    expect(byId.get("game")?.game).toEqual({ attemptsLeft: 2, passed: false });
    expect(byId.get("photo")?.submission).toEqual({ accepts: ["photo"] });
    expect(byId.get("spot")?.place).toEqual({ lat: 24.7, lng: 46.7, radiusM: 50 });
    expect(byId.get("scan")).toMatchObject({
      steps: null,
      meet: null,
      game: null,
      submission: null,
      place: null,
      firstBonus: null,
    });
    expect(JSON.stringify(view)).not.toContain("SECRET");
  });
});
