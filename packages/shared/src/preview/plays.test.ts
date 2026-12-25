import { describe, expect, it } from "vitest";
import { playBodies } from "./plays";
import { sampleOf, type PreviewStanding } from "./sample";
import type { PreviewCategory, PreviewQuest } from "./team";

const EVENT = { startsAt: "2027-01-10T14:00:00.000Z", endsAt: "2027-01-10T20:00:00.000Z" };
const NOW = new Date("2026-12-24T09:00:00.000Z");
const both = (text: string) => ({ ar: `${text} ع`, en: text });
const ICON = "00000000-0000-4000-8000-000000000009";

/** One quest of each type whose page asks for more, with a secret wherever its rules can hold one. */
const RULES: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  vote: {
    options: [
      { id: "a", text: both("Oud"), image: ICON, votes: "SECRET" },
      { id: "b", text: { en: "Rababa" } },
    ],
  },
  survey: {
    questions: [
      {
        id: "q1",
        kind: "choice",
        text: both("How was it?"),
        choices: [{ id: "x", text: both("Good") }],
      },
      { id: "q2", kind: "rating", text: both("Stars"), required: false },
    ],
  },
  quiz: {
    questions: ["1", "2", "3"].map((id) => ({
      id,
      text: both("SECRET question"),
      choices: [{ id: "x", text: both("SECRET choice") }],
      right: "SECRET",
    })),
    timerSeconds: 30,
  },
  passport: { needed: 2 },
  game: { game: "memory_match", level: "easy", attempts: 3, cooldownMinutes: null },
  share: { message: both("Come along"), link: "https://example.com/lantern" },
  enter_code: { code: "SECRET", hint: both("SECRET") },
};

const questOf = (type: string, change: Partial<PreviewQuest> = {}): PreviewQuest => ({
  id: type,
  type,
  title: both(type),
  description: both("What to do"),
  points: 10,
  repeatCap: 1,
  opensAt: null,
  closesAt: null,
  visible: true,
  config: RULES[type] ?? {},
  verification: [],
  place: null,
  ...(type === "passport"
    ? { steps: ["one", "two", "three"].map((id) => ({ id, name: both(id), code: "SECRET" })) }
    : {}),
  ...change,
});

const categoryOf = (
  quests: readonly PreviewQuest[],
  change: Partial<PreviewCategory> = {},
): PreviewCategory => ({
  id: "a",
  name: both("Start"),
  orderMode: "any",
  opensAt: null,
  unlockAfter: null,
  completionBonus: 0,
  refresh: "none",
  hidden: false,
  quests,
  ...change,
});

const ALL = [categoryOf(Object.keys(RULES).map((type) => questOf(type)))];

/** The answer of each quest's page by its type. */
const pages = (
  standing: PreviewStanding,
  categories: readonly PreviewCategory[] = ALL,
  off: readonly string[] = [],
) =>
  playBodies(categories, (feature) => !off.includes(feature), sampleOf(EVENT, standing, NOW), NOW);

describe("the page of a quest that is still to do", () => {
  const page = pages("first");

  it("has its answer for every type that asks for one, and only for those", () => {
    const asking = ["vote", "survey", "quiz", "passport", "game", "share"];
    expect(Object.keys(page).toSorted()).toEqual(
      asking.map((type) => `/v1/quests/${type}/${type}`).toSorted(),
    );
  });

  it("holds nothing a player may not read", () => {
    expect(JSON.stringify(page)).not.toContain("SECRET");
  });

  it("says of a quiz how long it is and what it pays, and not one question", () => {
    expect(page["/v1/quests/quiz/quiz"]).toEqual({
      status: "none",
      total: 3,
      pointsEach: 10,
      timerSeconds: 30,
      rightCount: 0,
      earned: 0,
      completionId: null,
      serverNow: NOW.toISOString(),
      current: null,
      answered: [],
    });
  });

  it("gives a vote its options, a survey its questions and a share its message, in both languages", () => {
    expect(page["/v1/quests/vote/vote"]).toEqual({
      options: [
        { id: "a", text: both("Oud"), image: ICON },
        { id: "b", text: { ar: null, en: "Rababa" } },
      ],
      mine: [],
    });
    expect(page["/v1/quests/survey/survey"]).toEqual({
      questions: [
        {
          id: "q1",
          kind: "choice",
          text: both("How was it?"),
          required: true,
          choices: [{ id: "x", text: both("Good") }],
        },
        { id: "q2", kind: "rating", text: both("Stars"), required: false, choices: null },
      ],
      answered: false,
    });
    expect(page["/v1/quests/share/share"]).toEqual({ ...RULES["share"], done: false });
  });

  it("shows a passport with no stamp yet, and a game with every attempt left", () => {
    expect(page["/v1/quests/passport/passport"]).toEqual({
      needed: 2,
      steps: ["one", "two", "three"].map((id) => ({ id, name: both(id), done: false })),
    });
    expect(page["/v1/quests/game/game"]).toMatchObject({
      game: "memory_match",
      level: "easy",
      target: { game: "memory_match", pairs: 6 },
      attempts: 3,
      used: 0,
      attemptsLeft: 3,
      passed: false,
      done: false,
    });
  });
});

describe("the page of a quest that is done", () => {
  it("shows it done: the vote cast, every answer right, the stamps it asks for", () => {
    const page = pages("done");
    expect(page["/v1/quests/vote/vote"]).toMatchObject({ mine: ["a"] });
    expect(page["/v1/quests/survey/survey"]).toMatchObject({ answered: true });
    expect(page["/v1/quests/share/share"]).toMatchObject({ done: true });
    expect(page["/v1/quests/quiz/quiz"]).toMatchObject({
      status: "finished",
      rightCount: 3,
      earned: 30,
      answered: [],
    });
    expect(page["/v1/quests/passport/passport"]).toMatchObject({
      steps: [{ done: true }, { done: true }, { done: false }],
    });
    expect(page["/v1/quests/game/game"]).toMatchObject({ passed: true, used: 1, attemptsLeft: 2 });
    expect(JSON.stringify(page)).not.toContain("SECRET");
  });
});

describe("a quest whose page nobody can open", () => {
  it("has no answer: a hidden one, a live poll, a type that is switched off", () => {
    const live = { ...RULES["vote"], live: { choices: "one" } };
    const list = [
      categoryOf([questOf("quiz", { visible: false }), questOf("vote", { config: live })]),
      categoryOf([questOf("survey")], { id: "b", hidden: true }),
      categoryOf([questOf("game"), questOf("share")], { id: "c" }),
    ];
    expect(pages("first", list, ["miniGames", "shareQuests"])).toEqual({});
  });

  it("nor has one whose rules are not whole yet", () => {
    const unfinished = ["vote", "survey", "game", "share"].map((type) =>
      questOf(type, { config: {} }),
    );
    expect(pages("first", [categoryOf(unfinished)])).toEqual({});
  });
});
