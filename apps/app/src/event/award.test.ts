import { describe, expect, it } from "vitest";
import {
  NOTHING_WON,
  awardAfter,
  awardOf,
  lastTry,
  purseSteps,
  quizPaid,
  sentPaid,
  type Paid,
} from "#src/event/award.ts";
import { quizStepOf, votedOf, type QuizStep } from "#src/event/plays.ts";
import {
  completionAnswer,
  paidExtrasOf,
  type Category,
  type Quest,
  type QuestsView,
} from "#src/event/quests-api.ts";
import { resultAnswerOf } from "#src/event/games.ts";
import { sendAnswer } from "#src/event/submissions.ts";
import { answered } from "#src/testing/answers.ts";
import { aList, aQuest, aStage } from "#src/testing/quests.ts";

const EVENT = "event-1";
const NOTHING_KNOWN = { eventId: EVENT, balance: null, rank: null };
const paid = (body: Record<string, unknown> = {}, more: Partial<Paid> = {}): Paid => ({
  ...paidExtrasOf(body),
  points: 60,
  ...more,
});
const quest = aQuest("gate", { points: 60 });
/** The award of a payment as it arrives, on a phone that knows this quest, or none. */
const first = (known: Quest | null, body: Record<string, unknown> = {}) =>
  awardOf(known, paid(body), NOTHING_KNOWN);

/** A payment with every extra the server knows, as each route that pays sends it. */
const EVERYTHING = {
  points: 60,
  score: 480,
  eventId: null,
  balance: 265,
  rank: 6,
  replayed: false,
  levelUp: { level: 2, title: { ar: "مستكشف", en: "Explorer" } },
  bonus: { points: 50, category: { ar: "السوق", en: "The souk" }, item: null },
  item: { name: { ar: "قميص", en: "T-shirt" }, outcome: "pending", until: null },
  boost: { multiplier: 2 },
  firstBonus: { points: 25, place: 3, slots: 50 },
  streakBonus: { points: 10, days: 3 },
};
const WHOLE = {
  quest,
  mode: "won",
  points: 60,
  balance: 265,
  rank: 6,
  before: { balance: 120, rank: 9 },
  quiz: null,
  first: { slots: 50, points: 25, place: 3 },
  firstGone: false,
  streak: { points: 10, days: 3 },
  item: EVERYTHING.item,
  level: EVERYTHING.levelUp,
  boosted: 2,
  met: null,
  paidIn: "here",
  stage: { name: { ar: "السوق", en: "The souk" }, points: 50, item: null },
  last: false,
};

/** Whether somebody else has the bonus that this quest did, or did not, still hold out. */
const gone = (body: Record<string, unknown>, offered: boolean) =>
  awardOf(quest, paid(body), { ...NOTHING_KNOWN, offered }).firstGone;

describe("awardOf", () => {
  it("keeps every win of a payment on its own, whichever kind of quest paid it", () => {
    const quizBody = {
      ...EVERYTHING,
      quiz: {
        status: "finished",
        total: 5,
        pointsEach: 20,
        timerSeconds: null,
        rightCount: 3,
        earned: 60,
        serverNow: "2026-12-24T10:00:00Z",
        current: null,
        answered: [],
      },
    };
    const answers = {
      code: completionAnswer(answered(EVERYTHING)),
      vote: votedOf(answered(EVERYTHING)),
      game: resultAnswerOf(answered({ ...EVERYTHING, verdict: "passed", result: {} })),
      text: sentPaid(sendAnswer(answered({ ...EVERYTHING, status: "approved" })) as never),
      quiz: quizPaid(quizStepOf(answered(quizBody)) as QuizStep),
    };
    for (const [kind, answer] of Object.entries(answers)) {
      expect(awardOf(quest, answer as Paid, { eventId: EVENT, ...WHOLE.before }), kind).toEqual({
        ...WHOLE,
        quiz: kind === "quiz" ? { right: 3, total: 5 } : null,
      });
    }
  });

  it("leaves out a first-N bonus that was missed", () => {
    const missed = paid({ firstBonus: { points: 25, place: null, slots: 50 } });
    expect(awardOf(quest, missed, NOTHING_KNOWN)).toMatchObject({ first: null, firstGone: false });
  });

  it("knows that it was still there a moment before, and only then", () => {
    const missed = { firstBonus: { points: 25, place: null, slots: 1 } };
    expect(gone(missed, true)).toBe(true);
    expect(gone(missed, false)).toBe(false);
    expect(gone({ firstBonus: { points: 25, place: 1, slots: 1 } }, true)).toBe(false);
    // Nothing was said about a bonus: an answer that waits for the team, or an older server.
    expect(gone({}, true)).toBe(false);
  });

  it("calls an answer that pays nothing the second time already recorded, never won", () => {
    expect(awardOf(quest, paid({ replayed: true }, { points: 0 }), NOTHING_KNOWN).mode).toBe(
      "again",
    );
    expect(awardOf(null, paid({ replayed: true }, { points: 0 }), NOTHING_KNOWN).mode).toBe(
      "again",
    );
  });

  it("shows a lost answer in full once it arrives, also for a quest worth nothing", () => {
    expect(awardOf(quest, paid({ replayed: true }), NOTHING_KNOWN).mode).toBe("won");
    const free = aQuest("hello", { points: 0 });
    expect(awardOf(free, paid({ replayed: true }, { points: 0 }), NOTHING_KNOWN).mode).toBe("won");
  });

  it("counts an answer in review as waiting", () => {
    const sent = sendAnswer(answered({ status: "pending", points: 30, balance: 120 }));
    expect(awardOf(quest, sentPaid(sent as never), NOTHING_KNOWN)).toMatchObject({
      mode: "waiting",
      points: 30,
      balance: 120,
    });
  });

  it("knows whose purse it went into, from the answer or from the quest the phone knows", () => {
    expect(first(quest).paidIn).toBe("here");
    expect(first(null).paidIn).toBe("unknown");
    expect(first(null, { eventId: EVENT }).paidIn).toBe("here");
    expect(first(null, { eventId: "event-2" }).paidIn).toBe("elsewhere");
  });

  it("names the player who was met", () => {
    expect(awardOf(quest, paid({}, { met: { username: "sami" } }), NOTHING_KNOWN).met).toBe("sami");
  });
});

const step = (status: string, rightCount = 0): QuizStep => ({
  kind: "quiz",
  ...paidExtrasOf({}),
  result: null,
  quiz: { status, rightCount, total: 5, earned: rightCount * 20 } as QuizStep["quiz"],
});

describe("quizPaid", () => {
  it("takes a finished quiz, also with no right answer", () => {
    expect(quizPaid(step("finished", 3))).toMatchObject({
      points: 60,
      quiz: { right: 3, total: 5 },
    });
    expect(quizPaid(step("finished"))).toMatchObject({ points: 0, quiz: { right: 0, total: 5 } });
  });

  it("takes nothing from one that runs, or that was taken back", () => {
    expect(quizPaid(step("open", 2))).toBeNull();
    expect(quizPaid(step("void", 2))).toBeNull();
  });
});

const won = awardOf(quest, paid(), NOTHING_KNOWN);
const done = (id: string) => aQuest(id, { state: "done", done: 1 });
/** The stage the award names once `gate` is done in a stage with these other quests, on a phone that held this list. */
const stageWith = (
  rest: readonly Quest[],
  rules: Partial<Category> = {},
  held: QuestsView | null = null,
) => awardAfter(won, "gate", aList(aStage("souk", [done("gate"), ...rest], rules)), held).stage;

const paidSoFar = (earned: number): Partial<Category> => ({
  bonus: { points: 50, earned, settled: earned > 0, item: null },
});

describe("awardAfter", () => {
  it("names the quest of a scan the phone did not know", () => {
    const unknown = awardOf(null, paid(), NOTHING_KNOWN);
    const list = aList(aStage("souk", [quest, aQuest("other")]));
    expect(awardAfter(unknown, "gate", list, null)).toMatchObject({ quest, paidIn: "here" });
  });

  it("says a quest no list has was paid in another event, but not one that has just left the list", () => {
    const list = aList(aStage("souk", [aQuest("other")]));
    expect(awardAfter(first(null), "gate", list, null).paidIn).toBe("elsewhere");
    expect(awardAfter(won, "gate", list, null)).toEqual(won);
    expect(awardAfter(first(null, { eventId: EVENT }), "gate", list, null).paidIn).toBe("here");
  });

  it("finds a finished stage the answer did not name, with what the server has paid for it since", () => {
    const others = [done("other")];
    const heldWith = (earned: number) =>
      aList(aStage("souk", [quest, done("other")], paidSoFar(earned)));
    expect(stageWith(others)).toEqual({ name: { ar: null, en: "souk" }, points: 0, item: null });
    expect(stageWith(others, paidSoFar(50), heldWith(0))?.points).toBe(50);
    expect(stageWith(others, paidSoFar(0), heldWith(0))?.points).toBe(0);
    // Paid long ago, before the organizer added this quest to the stage.
    expect(stageWith(others, paidSoFar(50), heldWith(50))?.points).toBe(0);
    // Nobody knows when.
    expect(stageWith(others, paidSoFar(50))?.points).toBe(0);
    expect(stageWith(others, paidSoFar(50), aList())?.points).toBe(0);
  });

  it("keeps the stage of the answer, with its bonus", () => {
    const named = awardOf(quest, paid(EVERYTHING), NOTHING_KNOWN);
    const list = aList(aStage("souk", [done("gate")]), aStage("oasis", [aQuest("palm")]));
    expect(awardAfter(named, "gate", list, null).stage).toEqual(WHOLE.stage);
  });

  it("finishes a stage by the server's rule: once each, without flash quests and missed goals", () => {
    const goal = {
      goalId: "g",
      title: { ar: null, en: null },
      measure: "points",
      threshold: 1,
      state: "missed",
      startsAt: "2026-12-24T08:00:00Z",
    } as const;
    const flash = { closesAt: "2026-12-24T10:00:00Z" };
    expect(stageWith([aQuest("again", { done: 1, repeatCap: 3 })])).not.toBeNull();
    expect(stageWith([aQuest("quick", { flash })])).not.toBeNull();
    expect(stageWith([aQuest("shut", { state: "locked", communityLock: goal })])).not.toBeNull();
    expect(stageWith([aQuest("open")])).toBeNull();
  });

  it("celebrates a stage once, not every time one of its quests is done again", () => {
    const list = aList(aStage("souk", [aQuest("gate", { done: 2, repeatCap: 3 }), done("other")]));
    expect(awardAfter(won, "gate", list, null).stage).toBeNull();
    const quick = aQuest("gate", { state: "done", done: 1, flash: { closesAt: "2026-12-24" } });
    const flashed = aList(aStage("souk", [quick, done("other")]));
    expect(awardAfter(won, "gate", flashed, null).stage).toBeNull();
  });

  it("knows the last quest of the event, as Home counts them", () => {
    const all = aList(aStage("souk", [done("gate")]), aStage("oasis", [done("palm")]));
    expect(awardAfter(won, "gate", all, null).last).toBe(true);
    const more = aList(aStage("souk", [done("gate")]), aStage("oasis", [aQuest("palm")]));
    expect(awardAfter(won, "gate", more, null).last).toBe(false);
  });

  it("finishes nothing with an answer in review or one that was on record", () => {
    const list = aList(aStage("souk", [done("gate")]));
    for (const answer of [paid({}, { waiting: true }), paid({ replayed: true }, { points: 0 })]) {
      const award = awardOf(quest, answer, NOTHING_KNOWN);
      expect(awardAfter(award, "gate", list, null)).toMatchObject({ stage: null, last: false });
    }
  });

  it("finishes a stage and the event with a game nobody won, which itself is worth nothing", () => {
    const lost = awardOf(quest, NOTHING_WON, NOTHING_KNOWN);
    expect(lost).toMatchObject({ mode: "spent", points: 0, stage: null });
    const list = aList(aStage("souk", [done("gate")]));
    expect(awardAfter(lost, "gate", list, null)).toMatchObject({
      mode: "spent",
      points: 0,
      stage: { points: 0 },
      last: true,
    });
  });

  it("says at once what the last try of a game paid by finishing its stage", () => {
    const { bonus } = EVERYTHING;
    const target = { game: "memory_match", pairs: 8, maxMoves: 20 } as const;
    const end = { kind: "short", result: {}, target, attemptsLeft: 0, closed: true } as const;
    const short = { ...end, ...paidExtrasOf({ balance: 170, bonus }) };
    const award = awardOf(quest, lastTry(short), { eventId: EVENT, balance: 120, rank: 9 });
    expect(award).toMatchObject({ mode: "spent", points: 0, stage: { points: bonus.points } });
    expect(purseSteps(award)).toEqual({ before: 120, sealed: 120, after: 170 });
    // Any other last try leaves that to the list.
    expect(lastTry({ kind: "refused" })).toBe(NOTHING_WON);
  });
});

describe("purseSteps", () => {
  const known = { eventId: EVENT, balance: 120, rank: 9 };
  const steps = (body: Record<string, unknown>, more: Partial<Paid> = {}) =>
    purseSteps(awardOf(quest, paid(body, more), known));

  it("goes from the old number to the new one, the bonus of a stage in a step of its own", () => {
    expect(steps({ balance: 180 })).toEqual({ before: 120, sealed: 180, after: 180 });
    expect(steps({ balance: 230, bonus: EVERYTHING.bonus })).toEqual({
      before: 120,
      sealed: 180,
      after: 230,
    });
  });

  it("stays where it is while an answer waits, or an answer does not say the balance", () => {
    const still = { before: 120, sealed: 120, after: 120 };
    expect(steps({ balance: 120 }, { waiting: true })).toEqual(still);
    expect(steps({ bonus: EVERYTHING.bonus })).toEqual(still);
  });

  it("is not there without a purse, or for another event's quest, and waits for an unknown one", () => {
    expect(purseSteps(awardOf(quest, paid({ balance: 180 }), NOTHING_KNOWN))).toBeNull();
    const unknown = awardOf(null, paid({ balance: 180 }), known);
    expect(purseSteps(unknown)).toEqual({ before: 120, sealed: 120, after: 120 });
    expect(purseSteps({ ...unknown, paidIn: "elsewhere" })).toBeNull();
  });
});
