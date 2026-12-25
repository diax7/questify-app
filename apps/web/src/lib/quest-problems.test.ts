import {
  QUEST_TYPE_NAMES,
  parseQuestConfig,
  type QuestType,
  type QuestVerification,
} from "@questify/shared";
import { describe, expect, it } from "vitest";
import { kindProblem, questProblems, refusedMove, refusedQuest } from "#src/lib/quest-problems.ts";
import { apiParts, blankQuest, type QuestDraft } from "#src/lib/quests.ts";

const text = (en: string) => ({ en });
const item = (id: string, en = id) => ({ id, text: en === "" ? {} : text(en) });
const many = (count: number) => Array.from({ length: count }, (_, at) => item(`${at}`));

/** A config of every kind that the server takes. */
const SOUND: Readonly<Record<QuestType, QuestDraft["config"]>> = {
  scan_qr: {},
  challenge: {},
  location: {},
  enter_code: { code: "NAJD2030" },
  submission: { accepts: ["photo"] },
  vote: { options: [item("a"), item("b")] },
  quiz: {
    questions: [{ ...item("q1"), choices: [item("a"), item("b")], right: "a" }],
    timerSeconds: null,
  },
  survey: { questions: [{ ...item("s1"), kind: "rating", required: true }] },
  share: { message: text("Come along"), link: "https://example.com/x" },
  passport: { needed: 2, steps: [item("one"), item("two")] },
  meet: { dailyCap: 5 },
  game: { game: "memory_match", level: "easy", attempts: 1, cooldownMinutes: null },
};

const VERIFIED: ReadonlySet<QuestType> = new Set(["scan_qr", "location"]);

const draft = (type: QuestType, change: Partial<QuestDraft> = {}): QuestDraft => ({
  ...blankQuest("c1"),
  type,
  titleEn: "A quest",
  repeatCap: 10,
  config: SOUND[type],
  verification: VERIFIED.has(type) ? ["quest_qr"] : type === "challenge" ? ["my_qr"] : [],
  ...(type === "location" ? { placeLat: "24.7", placeLng: "46.6" } : {}),
  ...change,
});

const wrong = (type: QuestType, change: Partial<QuestDraft> = {}) =>
  Object.fromEntries(
    Object.entries(questProblems(draft(type, change))).map(([field, one]) => [field, one?.says]),
  );

const config = (type: QuestType, change: object) =>
  wrong(type, { config: { ...SOUND[type], ...change } });

describe("a quest the server takes", () => {
  it.each(QUEST_TYPE_NAMES)("%s has nothing wrong with it", (type) => {
    expect(wrong(type)).toEqual({});
    expect(parseQuestConfig(type, apiParts(draft(type)).config)).toBeDefined();
  });
});

describe("what every kind asks for", () => {
  it("is a title in one language at least, and points that are a whole number", () => {
    expect(wrong("scan_qr", { titleEn: " " })).toEqual({ title: "quests.invalid.title" });
    expect(wrong("scan_qr", { titleEn: "", titleAr: "مهمة" })).toEqual({});
    for (const points of [Number.NaN, -1, 2.5, 100_001]) {
      expect(wrong("scan_qr", { points })).toEqual({ points: "editors.wrong.range" });
    }
    expect(wrong("scan_qr", { points: 0 })).toEqual({});
    expect(wrong("scan_qr", { points: 100_000 })).toEqual({});
  });

  it("is a number of times, where a kind can be done more than once", () => {
    expect(wrong("scan_qr", { repeatCap: 0 })).toEqual({ repeatCap: "editors.wrong.range" });
    expect(wrong("scan_qr", { repeatCap: 101 })).toEqual({ repeatCap: "editors.wrong.range" });
    expect(wrong("vote", { repeatCap: 0 })).toEqual({});
  });

  it("says the limits of a number", () => {
    expect(questProblems(draft("scan_qr", { minutes: "0" })).minutes).toEqual({
      says: "editors.wrong.range",
      numbers: { min: 1, max: 240 },
    });
    expect(wrong("scan_qr", { minutes: "240" })).toEqual({});
    expect(wrong("scan_qr", { minutes: "ten" })).toEqual({ minutes: "editors.wrong.range" });
  });
});

describe("what one kind asks for", () => {
  it("names the very field that is wrong", () => {
    expect(config("enter_code", { code: "abc" })).toEqual({ code: "quests.field.codeHint" });
    expect(config("vote", { options: [item("a", ""), item("b")] })).toEqual({
      "option:a": "editors.wrong.choice",
    });
    expect(
      config("quiz", {
        questions: [{ ...item("q1", ""), choices: [item("a"), item("b", "")], right: "a" }],
        timerSeconds: 4,
      }),
    ).toEqual({
      "question:q1": "editors.wrong.question",
      "choice:b": "editors.wrong.choice",
      timer: "editors.wrong.range",
    });
    expect(config("survey", { questions: [{ ...item("s1", ""), kind: "text" }] })).toEqual({
      "question:s1": "editors.wrong.question",
    });
  });

  it("wants words and a safe link to share", () => {
    expect(config("share", { message: {} })).toEqual({ message: "editors.wrong.message" });
    for (const link of ["example.com", "http://example.com", "https://a b"]) {
      expect(config("share", { link })).toEqual({ link: "editors.wrong.link" });
    }
    const { link: _link, ...bare } = SOUND.share;
    expect(wrong("share", { config: bare })).toEqual({});
  });

  it("wants every stamp named, and no more of them than there are", () => {
    expect(config("passport", { steps: [item("one", ""), item("two")] })).toEqual({
      "step:one": "editors.wrong.step",
    });
    expect(questProblems(draft("passport", { config: { ...SOUND.passport, needed: 3 } }))).toEqual({
      needed: { says: "editors.wrong.range", numbers: { min: 1, max: 2 } },
    });
  });

  it("wants one stamp at least, and no more than the server takes", () => {
    expect(config("passport", { needed: 1, steps: [] })).toEqual({
      needed: "quests.invalid.steps",
    });
    expect(config("passport", { steps: many(31) })).toEqual({ needed: "quests.invalid.steps" });
    expect(config("passport", { needed: 30, steps: many(30) })).toEqual({});
  });

  it("lets a day hold no more meetings than the quest", () => {
    expect(wrong("meet", { repeatCap: 5 })).toEqual({});
    expect(config("meet", { dailyCap: 51 })).toEqual({ dailyCap: "editors.wrong.range" });
    expect(wrong("meet", { repeatCap: 4 })).toEqual({ repeatCap: "editors.wrong.belowDay" });
  });

  it("reads a game's attempts, or the wait between endless ones", () => {
    expect(config("game", { attempts: 11 })).toEqual({ attempts: "editors.wrong.range" });
    expect(config("game", { attempts: null, cooldownMinutes: Number.NaN })).toEqual({
      cooldown: "editors.wrong.range",
    });
    expect(config("game", { attempts: null, cooldownMinutes: 30 })).toEqual({});
  });

  it("reads how long a live poll stays open", () => {
    const live = { choices: "one", results: "after_vote", minutes: 0 };
    expect(config("vote", { live })).toEqual({ pollMinutes: "editors.wrong.range" });
  });

  it("asks for a way to verify where a kind has some", () => {
    expect(wrong("scan_qr", { verification: [] })).toEqual({
      verification: "quests.invalid.verification",
    });
    expect(
      wrong("scan_qr", { verification: ["my_nose"] as unknown as QuestVerification[] }),
    ).toEqual({
      verification: "quests.invalid.verification",
    });
  });

  it("says its own text for what no field explains (OD-32)", () => {
    const twice = [item("a"), item("a")];
    expect(config("vote", { options: twice })).toEqual({ "option:a": "editors.wrong.vote" });
    const says = QUEST_TYPE_NAMES.map((type) => Object.values(kindProblem(draft(type)))[0]?.says);
    expect(says).not.toContain(undefined);
    expect(says).not.toContain("quests.invalid.config");
    expect(new Set(says.filter((key) => key !== "quests.invalid.verification")).size).toBe(9);
  });
});

describe("when and where", () => {
  const opensAt = "2030-11-01T10:00";
  it("closes after it opens", () => {
    expect(wrong("scan_qr", { opensAt, closesAt: opensAt })).toEqual({
      closesAt: "quests.invalid.closesAt",
    });
    expect(wrong("scan_qr", { opensAt, closesAt: "2030-11-01T10:01" })).toEqual({});
  });

  it("asks a shown flash quest for both its times, at most a day apart", () => {
    const flash = { flash: true, visible: true };
    expect(wrong("scan_qr", flash)).toEqual({ opensAt: "quests.invalid.flashWindow" });
    expect(wrong("scan_qr", { ...flash, opensAt })).toEqual({
      closesAt: "quests.invalid.flashWindow",
    });
    expect(wrong("scan_qr", { ...flash, opensAt, closesAt: "2030-11-02T10:01" })).toEqual({
      closesAt: "quests.invalid.flashWindow",
    });
    expect(wrong("scan_qr", { ...flash, visible: false })).toEqual({});
    expect(wrong("scan_qr", { ...flash, flashRunning: true })).toEqual({});
    const live = { choices: "one", results: "never", minutes: 5 };
    expect(wrong("vote", { ...flash, config: { ...SOUND.vote, live } })).toEqual({
      flash: "quests.invalid.flash",
    });
  });

  it("says nothing of hours that are not the form's to send", () => {
    const hours = { opensAt, closesAt: opensAt };
    expect(wrong("vote", hours)).toEqual({ closesAt: "quests.invalid.closesAt" });
    const live = { choices: "one", results: "never", minutes: 5 };
    expect(wrong("vote", { ...hours, config: { ...SOUND.vote, live } })).toEqual({});
    // Launched and ended within the same minute.
    expect(wrong("scan_qr", { ...hours, flash: true, flashRunning: true })).toEqual({});
  });

  it("takes a whole pin or none, and one that has to be there", () => {
    expect(wrong("scan_qr", { placeLat: "24.7" })).toEqual({ lng: "editors.wrong.lng" });
    expect(wrong("scan_qr", { placeLat: "91", placeLng: "46" })).toEqual({
      lat: "editors.wrong.lat",
    });
    expect(wrong("location", { placeLat: "", placeLng: "" })).toEqual({
      lat: "editors.wrong.lat",
      lng: "editors.wrong.lng",
    });
    for (const placeRadius of ["19", "2001", "50.5", ""]) {
      expect(wrong("location", { placeRadius })).toEqual({ radius: "editors.wrong.range" });
    }
    expect(wrong("location", { placeRadius: "2000" })).toEqual({});
    // A quest that can have no pin keeps what was typed before its kind changed, and says nothing of it.
    expect(wrong("quiz", { placeLat: "91" })).toEqual({});
  });
});

describe("the bonus for the first players", () => {
  it("is read once it is on, and never goes under those who have it", () => {
    expect(wrong("scan_qr", { firstBonusPoints: 0 })).toEqual({});
    expect(wrong("scan_qr", { firstBonusOn: true, firstBonusPoints: 0 })).toEqual({
      firstBonusPoints: "editors.wrong.range",
    });
    const firstBonusSaved = { points: 5, slots: 10, given: 7, left: 3, locked: true };
    expect(
      questProblems(draft("scan_qr", { firstBonusOn: true, firstBonusSlots: 6, firstBonusSaved })),
    ).toEqual({
      firstBonusSlots: { says: "editors.wrong.range", numbers: { min: 7, max: 1000 } },
    });
    expect(wrong("scan_qr", { firstBonusOn: true, firstBonusSlots: 7, firstBonusSaved })).toEqual(
      {},
    );
  });
});

const refused = (code: string, details: object = {}, type: QuestType = "quiz") =>
  refusedQuest({ code, details }, draft(type));

describe("what the server refuses", () => {
  it("stands under the field it is about", () => {
    expect(refused("invalid_quest", { field: "title" })).toEqual({
      title: { says: "quests.invalid.title" },
    });
    expect(refused("invalid_quest", { field: "flashWindow" })).toEqual({
      closesAt: { says: "quests.invalid.flashWindow" },
    });
    expect(refused("invalid_quest", { field: "config" })).toEqual({
      "question:q1": { says: "editors.wrong.quiz" },
    });
    expect(refused("below_given", { given: 4 })).toEqual({
      firstBonusSlots: { says: "editors.wrong.range", numbers: { min: 4, max: 1000 } },
    });
    expect(refused("invalid_first_bonus", { field: "slots" })).toEqual({
      firstBonusSlots: { says: "quests.invalid.firstBonus" },
    });
    // Somebody was first while the form stood open.
    expect(refused("first_bonus_paid", {})).toEqual({
      firstBonusPoints: { says: "editors.wrong.bonusGiven" },
    });
  });

  it("is said of a quest that was carried into a stage which does not take it", () => {
    expect(refusedMove({ code: "invalid_quest", details: { field: "refresh" } })).toBe(
      "quests.invalid.refresh",
    );
    expect(refusedMove({ code: "invalid_quest", details: { field: "title" } })).toBeUndefined();
    expect(refusedMove({ code: "quest_locked" })).toBeUndefined();
  });

  it("is said in its own words when it is about no field", () => {
    expect(refused("quest_locked")).toBeUndefined();
    expect(refused("invalid_quest", { field: "something new" })).toBeUndefined();
    expect(refusedQuest(undefined, draft("quiz"))).toBeUndefined();
  });
});
