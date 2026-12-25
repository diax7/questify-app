import { describe, expect, it } from "vitest";
import {
  REVEAL_WAIT_MS,
  announces,
  quizAction,
  quizStage,
  quizStepOf,
  quizViewOf,
  secondsLeft,
  voteViewOf,
  votedOf,
  type QuizView,
} from "#src/event/plays.ts";

const text = (en: string) => ({ ar: null, en });
const choices = [
  { id: "r", text: text("Right") },
  { id: "w", text: text("Wrong") },
];
const question = {
  position: 1,
  id: "q1",
  text: text("Q1"),
  choices,
  closesAt: null,
  servedAt: "x",
};
const answered = {
  position: 1,
  id: "q1",
  text: text("Q1"),
  choices,
  choiceId: "w",
  rightChoiceId: "r",
  right: false,
  closed: false,
};
const quiz = (fields: Partial<QuizView> = {}) => ({
  status: "open" as QuizView["status"],
  total: 2,
  pointsEach: 10,
  timerSeconds: null,
  rightCount: 0,
  earned: 0,
  completionId: null,
  serverNow: "2030-01-01T10:00:00.000Z",
  current: null,
  answered: [],
  ...fields,
});

const ok = (body: unknown) => ({ kind: "ok" as const, status: 200, body, headers: new Headers() });
const refused = {
  kind: "error" as const,
  status: 409,
  code: "already_voted",
  message: { ar: "ع", en: "e" },
  details: {},
  headers: new Headers(),
};

describe("the vote", () => {
  it("reads the options and the player's choice, and refuses anything malformed", () => {
    expect(voteViewOf({ options: choices, mine: [] })).toEqual({ options: choices, mine: [] });
    expect(voteViewOf({ options: choices, mine: ["r", "w"] })?.mine).toEqual(["r", "w"]);
    expect(voteViewOf({ options: [{ id: 1 }], mine: [] })).toBeUndefined();
    expect(voteViewOf({ options: choices, mine: "r" })).toBeUndefined();
    expect(voteViewOf({ options: choices, mine: [3] })).toBeUndefined();
    expect(voteViewOf(null)).toBeUndefined();
  });

  it("answers a vote with its points, or the refusal's own words", () => {
    expect(votedOf(ok({ points: 25, levelUp: null }))).toEqual({
      kind: "voted",
      points: 25,
      eventId: null,
      balance: null,
      rank: null,
      replayed: false,
      levelUp: null,
      bonus: null,
      item: null,
      boost: null,
      firstBonus: null,
      streakBonus: null,
    });
    expect(votedOf(ok({ points: 25, streakBonus: { points: 10, days: 2 } }))).toMatchObject({
      streakBonus: { points: 10, days: 2 },
    });
    expect(votedOf(ok({ points: 25, streakBonus: "yes" }))).toMatchObject({ streakBonus: null });
    expect(votedOf(ok({ points: 50, boost: { multiplier: 2 } }))).toMatchObject({
      boost: { multiplier: 2 },
    });
    expect(votedOf(ok({ points: 50, boost: { multiplier: 1 } }))).toMatchObject({ boost: null });
    const bonus = { points: 40, category: { ar: null, en: "Stage" } };
    expect(votedOf(ok({ points: 25, bonus: { categoryId: "c", ...bonus } }))).toMatchObject({
      bonus,
    });
    expect(votedOf(ok({ points: 0, replayed: true }))).toMatchObject({ points: 0, replayed: true });
    expect(votedOf(ok({ points: 0, replayed: "yes" }))).toMatchObject({ replayed: false });
    expect(votedOf(ok({}))).toEqual({ kind: "network" });
    expect(votedOf(refused)).toEqual({
      kind: "refused",
      code: "already_voted",
      message: { ar: "ع", en: "e" },
    });
    expect(votedOf({ kind: "network" })).toEqual({ kind: "network" });
    expect(votedOf({ kind: "signed_out" })).toEqual({ kind: "signed_out" });
  });
});

describe("the quiz", () => {
  it("starts once and serves question one without another tap, with a different key for each POST", async () => {
    const calls: string[] = [];
    let counter = 0;
    const result = await quizAction(
      {
        request: async ({ path, headers }) => {
          calls.push(path + " " + headers?.["idempotency-key"]);
          return ok({ quiz: quiz({ current: calls.length === 1 ? null : question }) });
        },
      },
      "a/b",
      "start",
      () => String(++counter),
    );
    expect(calls).toEqual(["/v1/quests/a%2Fb/quiz/start 1", "/v1/quests/a%2Fb/quiz/next 2"]);
    expect(result).toMatchObject({ kind: "quiz", quiz: { current: { id: "q1" } } });
  });

  it("never advances past a question, a reveal, a finished attempt or a failed start", async () => {
    for (const first of [
      ok({ quiz: quiz({ current: question }) }),
      ok({ quiz: quiz({ answered: [answered] }) }),
      ok({ quiz: quiz({ status: "finished" }) }),
      { kind: "network" as const },
    ]) {
      const paths: string[] = [];
      const result = await quizAction(
        {
          request: async ({ path }) => {
            paths.push(path);
            return first;
          },
        },
        "q",
        "start",
        () => "key",
      );
      expect(paths).toEqual(["/v1/quests/q/quiz/start"]);
      expect(result).toEqual(quizStepOf(first));
    }
  });

  it("returns a failed first serve and Resume requests just the pending question", async () => {
    const paths: string[] = [];
    const move = (action: "start" | "next") =>
      quizAction(
        {
          request: async ({ path }) => {
            paths.push(path);
            if (paths.length === 2) return { kind: "network" };
            return ok({ quiz: quiz({ current: paths.length === 1 ? null : question }) });
          },
        },
        "q",
        action,
        () => String(paths.length),
      );
    expect(await move("start")).toEqual({ kind: "network" });
    expect(await move("next")).toMatchObject({ kind: "quiz", quiz: { current: { id: "q1" } } });
    expect(paths).toEqual([
      "/v1/quests/q/quiz/start",
      "/v1/quests/q/quiz/next",
      "/v1/quests/q/quiz/next",
    ]);
  });

  it("reads the quiz, and refuses a malformed one", () => {
    expect(quizViewOf(quiz({ current: question }))?.current).toEqual({
      position: 1,
      id: "q1",
      text: text("Q1"),
      choices,
      closesAt: null,
    });
    expect(quizViewOf(quiz({ answered: [answered] }))?.answered).toEqual([answered]);
    expect(quizViewOf({ ...quiz(), status: "lost" })).toBeUndefined();
    expect(quizViewOf({ ...quiz(), total: "2" })).toBeUndefined();
    expect(quizViewOf({ ...quiz(), timerSeconds: "30" })).toBeUndefined();
    expect(quizViewOf({ ...quiz(), current: { id: "q1" } })).toBeUndefined();
    expect(quizViewOf({ ...quiz(), answered: [{ ...answered, right: "no" }] })).toBeUndefined();
    expect(quizViewOf({ ...quiz(), serverNow: 1 })).toBeUndefined();
    expect(quizViewOf("x")).toBeUndefined();
  });

  it("reads a whole quiz and keeps only the fields it knows", () => {
    expect(quizViewOf(quiz({ current: question, answered: [answered], timerSeconds: 30 }))).toEqual(
      {
        status: "open",
        total: 2,
        pointsEach: 10,
        timerSeconds: 30,
        rightCount: 0,
        earned: 0,
        serverNow: "2030-01-01T10:00:00.000Z",
        current: {
          position: 1,
          id: "q1",
          text: text("Q1"),
          choices,
          closesAt: null,
        },
        answered: [answered],
      },
    );
    for (const status of ["none", "open", "finished", "void"] as const) {
      expect(quizViewOf(quiz({ status }))?.status).toBe(status);
    }
    expect(quizViewOf(quiz({ timerSeconds: null }))?.timerSeconds).toBeNull();
    expect(quizViewOf(quiz({ timerSeconds: 0, total: 0, earned: 0 }))).toMatchObject({
      timerSeconds: 0,
      total: 0,
    });
    expect(
      quizViewOf(quiz({ current: { ...question, closesAt: "2030-01-01T10:00:30Z" } }))?.current,
    ).toMatchObject({ closesAt: "2030-01-01T10:00:30Z" });
  });

  it("refuses a quiz whose fields are not the right kind", () => {
    for (const junk of [undefined, null, 0, "x", true, [], {}]) {
      expect(quizViewOf(junk), JSON.stringify(junk)).toBeUndefined();
    }
    for (const status of [undefined, null, "", "lost", "Open", 1]) {
      expect(quizViewOf({ ...quiz(), status }), String(status)).toBeUndefined();
    }
    for (const name of ["total", "pointsEach", "rightCount", "earned"]) {
      for (const junk of [undefined, null, "2", "", true, {}]) {
        expect(quizViewOf({ ...quiz(), [name]: junk }), `${name}=${String(junk)}`).toBeUndefined();
      }
    }
    for (const junk of [undefined, "30", true, {}]) {
      expect(quizViewOf({ ...quiz(), timerSeconds: junk }), String(junk)).toBeUndefined();
    }
    for (const junk of [undefined, null, 1, true, {}]) {
      expect(quizViewOf({ ...quiz(), serverNow: junk }), String(junk)).toBeUndefined();
    }
    for (const junk of [undefined, null, "x", {}, 1]) {
      expect(quizViewOf({ ...quiz(), answered: junk }), String(junk)).toBeUndefined();
    }
    for (const junk of [null, "x", 1, {}, [], { ...answered, choiceId: 3 }]) {
      expect(
        quizViewOf({ ...quiz(), answered: [answered, junk] }),
        JSON.stringify(junk),
      ).toBeUndefined();
    }
  });

  it("refuses a quiz whose answered question or current question is malformed", () => {
    for (const field of ["position", "id", "text", "choices", "rightChoiceId", "right", "closed"]) {
      const { [field]: _gone, ...rest } = answered as Record<string, unknown>;
      expect(quizViewOf({ ...quiz(), answered: [rest] }), field).toBeUndefined();
    }
    expect(quizViewOf(quiz({ answered: [{ ...answered, choiceId: null }] }))).toBeDefined();
    const { choiceId: _unset, ...unanswered } = answered;
    expect(quizViewOf({ ...quiz(), answered: [unanswered] })).toBeUndefined();
    expect(quizViewOf({ ...quiz(), current: undefined })).toBeUndefined();
    for (const field of ["position", "id", "text", "choices", "closesAt"]) {
      const { [field]: _gone, ...rest } = question as Record<string, unknown>;
      expect(quizViewOf({ ...quiz(), current: rest }), field).toBeUndefined();
    }
    for (const current of [
      "x",
      1,
      true,
      [],
      { ...question, position: "1" },
      { ...question, closesAt: 5 },
      { ...question, choices: [{ id: 1 }] },
      { ...question, text: "Q" },
    ]) {
      expect(quizViewOf({ ...quiz(), current }), JSON.stringify(current)).toBeUndefined();
    }
  });

  it("reads a step with its result, level and refusal", () => {
    const step = quizStepOf(
      ok({ quiz: quiz(), levelUp: null, result: { right: true, rightChoiceId: "r" }, rank: 1 }),
    );
    expect(step).toMatchObject({ kind: "quiz", result: { right: true, rightChoiceId: "r" } });
    expect(quizStepOf(ok({ quiz: quiz(), levelUp: null }))).toMatchObject({
      result: null,
      bonus: null,
    });
    expect(
      quizStepOf(ok({ quiz: quiz(), bonus: { points: 30, category: { ar: "عام", en: null } } })),
    ).toMatchObject({ bonus: { points: 30, category: { ar: "عام", en: null } } });
    expect(quizStepOf(ok({ quiz: {} }))).toEqual({ kind: "network" });
    expect(quizStepOf(refused)).toMatchObject({ kind: "refused", code: "already_voted" });
  });

  it("names the stage the sheet shows", () => {
    expect(quizStage(quiz({ status: "none" }))).toEqual({ kind: "intro" });
    expect(quizStage(quiz())).toEqual({ kind: "intro" });
    expect(quizStage(quiz({ current: question }))).toMatchObject({ kind: "question" });
    expect(quizStage(quiz({ answered: [answered] }))).toEqual({ kind: "reveal", answered });
    expect(quizStage(quiz({ status: "finished", rightCount: 1, earned: 10 }))).toEqual({
      kind: "result",
      rightCount: 1,
      earned: 10,
      void: false,
    });
    expect(quizStage(quiz({ status: "void", rightCount: 1, earned: 10 }))).toMatchObject({
      earned: 0,
      void: true,
    });
  });

  it("counts seconds on the server's clock, never below zero", () => {
    const clock = { serverNow: "2030-01-01T10:00:00.000Z", receivedAt: 1000 };
    // The phone's clock is far off; only the time since the answer arrived counts.
    expect(secondsLeft("2030-01-01T10:00:30.000Z", clock, 1000)).toBe(30);
    expect(secondsLeft("2030-01-01T10:00:30.000Z", clock, 11_500)).toBe(20);
    expect(secondsLeft("2030-01-01T10:00:30.000Z", clock, 99_000)).toBe(0);
    expect(secondsLeft(null, clock, 1000)).toBeNull();
    expect(REVEAL_WAIT_MS).toBe(2500);
  });

  it("announces the time every 10 seconds and at 5", () => {
    expect([30, 20, 10, 5].every(announces)).toBe(true);
    expect([29, 6, 4, 0].some(announces)).toBe(false);
    expect(announces(null)).toBe(false);
  });
});
