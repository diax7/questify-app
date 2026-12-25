import { MEET_DAILY_CAP, QUEST_TYPE_NAMES } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  changed,
  copyOf,
  listIn,
  newCode,
  newQuizQuestion,
  startingConfig,
  withAnswers,
  withKind,
  without,
  withSteps,
  withWords,
  wordsIn,
  type Item,
  type QuizQuestion,
  type SurveyQuestion,
} from "#src/lib/quest-config.ts";
import { blankQuest } from "#src/lib/quests.ts";

const ids = (type: "vote" | "passport", key: string) =>
  listIn(startingConfig(type), key).map(({ id }) => id);
const item = (id: string): Item => ({ id, text: { en: id } });

describe("what a new quest of each kind starts with", () => {
  it("is something for every kind, and its own ids each time", () => {
    for (const type of QUEST_TYPE_NAMES) {
      expect(startingConfig(type)).toEqual(expect.any(Object));
    }
    expect(ids("vote", "options")).toHaveLength(2);
    expect(new Set([...ids("vote", "options"), ...ids("vote", "options")]).size).toBe(4);
    expect(ids("passport", "steps")).toHaveLength(1);
    expect(startingConfig("meet")).toEqual({ dailyCap: MEET_DAILY_CAP.default });
    expect(startingConfig("scan_qr")).toEqual({});
  });

  it("marks the first answer of a new quiz question as the right one", () => {
    const { choices, right } = newQuizQuestion();
    expect(choices).toHaveLength(2);
    expect(right).toBe(choices[0]?.id);
  });

  it("makes codes nobody misreads", () => {
    const codes = Array.from({ length: 50 }, newCode);
    for (const code of codes) {
      expect(code).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
    }
    expect(new Set(codes).size).toBe(50);
  });
});

describe("changing what a kind holds", () => {
  it("reads a list and words, and nothing where there is none", () => {
    expect(listIn({ options: [item("a")] }, "options")).toEqual([item("a")]);
    expect(listIn({ options: "a" }, "options")).toEqual([]);
    expect(wordsIn({ en: "a" })).toEqual({ en: "a" });
    expect(wordsIn(null)).toEqual({});
    expect(wordsIn("a")).toEqual({});
  });

  it("leaves an emptied language out", () => {
    expect(withWords({ ar: "أ" }, "en", "A")).toEqual({ ar: "أ", en: "A" });
    expect(withWords({ ar: "أ", en: "A" }, "ar", "")).toEqual({ en: "A" });
  });

  it("changes and drops one part, the others stay", () => {
    expect(changed([item("a"), item("b")], "b", { text: { en: "B" } })).toEqual([
      item("a"),
      { id: "b", text: { en: "B" } },
    ]);
    expect(without({ a: 1, b: 2 }, "a")).toEqual({ b: 2 });
  });

  it("gives a quiz question another right answer when its right one goes", () => {
    const question: QuizQuestion = { ...item("q"), choices: [item("a"), item("b")], right: "b" };
    expect(withAnswers(question, [item("a"), item("b"), item("c")]).right).toBe("b");
    expect(withAnswers(question, [item("a"), item("c")]).right).toBe("a");
    expect(withAnswers(question, []).right).toBe("");
  });

  it("gives a survey question choices only when there is something to choose", () => {
    const question: SurveyQuestion = {
      ...item("q"),
      kind: "choice",
      required: true,
      choices: [item("a"), item("b")],
    };
    const rating = withKind(question, "rating");
    expect(rating).toEqual({ ...item("q"), kind: "rating", required: true });
    expect(withKind(rating, "choice").choices).toHaveLength(2);
    expect(withKind(question, "choice")).toEqual(question);
  });

  it("keeps a stamp card asking for all its steps, and never for more than it has", () => {
    const three = [item("a"), item("b"), item("c")];
    const card = (needed: number, count: number) => ({ needed, steps: three.slice(0, count) });
    expect(withSteps(card(2, 2), three)).toEqual({ needed: 3, steps: three });
    expect(withSteps(card(1, 2), three)).toEqual({ needed: 1, steps: three });
    expect(withSteps(card(2, 3), [item("a")])).toEqual({ needed: 1, steps: [item("a")] });
    expect(withSteps({}, three)).toEqual({ needed: 1, steps: three });
  });
});

describe("a copy of a quest", () => {
  const draft = blankQuest("c1");

  it("starts as if nothing had happened to it", () => {
    const copy = copyOf({
      ...draft,
      pollSent: true,
      firstBonusStop: true,
      firstBonusSaved: { points: 5, slots: 5, given: 2, left: 3, locked: true },
    });
    expect(copy).toEqual({ ...draft, pollSent: false, firstBonusSaved: null });
  });

  it("has steps of its own", () => {
    const steps = [{ id: "s1", saved: true, text: { en: "One" } }];
    const copy = copyOf({ ...draft, type: "passport", config: { needed: 1, steps } });
    expect(copy.config).toEqual({ needed: 1, steps: [{ id: "s1", text: { en: "One" } }] });
  });

  it("asks for a secret code of its own", () => {
    const config = { code: "NAJD2030", hint: { en: "On the wall" } };
    expect(copyOf({ ...draft, type: "enter_code", config }).config).toEqual({
      hint: { en: "On the wall" },
    });
  });

  it("waits to be launched when it is a flash quest", () => {
    const flash = {
      ...draft,
      flash: true,
      flashRunning: true,
      visible: true,
      opensAt: "2030-11-01T10:00",
      closesAt: "2030-11-01T10:10",
    };
    expect(copyOf(flash)).toMatchObject({
      flash: true,
      flashRunning: false,
      visible: false,
      opensAt: "",
      closesAt: "",
    });
  });
});
