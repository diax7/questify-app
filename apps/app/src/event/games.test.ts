import {
  DEFAULT_TERMS,
  ENGINE_VERSIONS,
  LEVELS,
  MESSAGES,
  createTranslator,
  memoryMatchV1,
  replay,
  slidePuzzleV1,
  type GameTarget,
  type Language,
  type MessageKey,
} from "@questify/shared";
import { afterEach, describe, expect, it } from "vitest";
import type { ApiRequest } from "#src/api/client.ts";
import type { AuthedResult } from "#src/api/session.ts";
import {
  attemptsLine,
  isNotNow,
  levelLine,
  notNowOf,
  overLine,
  overWords,
  type RoundOver,
} from "#src/event/game-words.ts";
import {
  clockOffset,
  gameSheetOf,
  issuedRounds,
  pendingResultOf,
  resultAnswerOf,
  roundAnswerOf,
  sendGameResult,
  sheetAction,
  startGameRound,
  unplayedRound,
  wasLast,
  windowOpen,
  type GameSheet,
  type IssuedRound,
  type NotNow,
} from "#src/event/games.ts";
import { paidExtrasOf } from "#src/event/quests-api.ts";
import { drawable, faceUp, gateTap, limitOf, secondsLeftOf } from "#src/games/round.ts";
import { withWords } from "#src/i18n/words.ts";
import { answered, refused } from "#src/testing/answers.ts";

const translate = createTranslator(MESSAGES);
const tIn = (language: Language) =>
  withWords(
    (key: MessageKey, values?: Readonly<Record<string, string | number>>) =>
      translate(key, language, values),
    DEFAULT_TERMS,
    language,
  );
const en = tIn("en");
const ar = tIn("ar");

const NOW = Date.parse("2030-01-01T10:00:00Z");
const SHEET_BODY = {
  game: "memory_match",
  level: "medium",
  params: LEVELS.memory_match.medium,
  target: { game: "memory_match", pairs: 8, maxMoves: 20 },
  attempts: 3,
  cooldownMinutes: null,
  used: 1,
  attemptsLeft: 2,
  passed: false,
  done: false,
  retryAt: null,
  open: null,
  last: null,
  serverNow: "2030-01-01T10:00:05Z",
};
const SHEET = gameSheetOf(SHEET_BODY) as GameSheet;

const ROUND: IssuedRound = {
  questId: "q1",
  roundId: "7",
  game: "slide_puzzle",
  level: "easy",
  seed: -44,
  params: LEVELS.slide_puzzle.easy,
  engineVersion: 1,
  deadlineAt: "2030-01-01T10:13:00Z",
  offsetMs: 0,
};
const DONE = { inputs: [{ t: 120, tile: 3 }], claimed: { moves: 1 } };

/** A session that writes down what it is asked and answers this. */
const writing = (answer: AuthedResult) => {
  const sent: Omit<ApiRequest, "accessToken">[] = [];
  const request = async (asked: Omit<ApiRequest, "accessToken">) => {
    sent.push(asked);
    return answer;
  };
  return { sent, session: { request } };
};

describe("the game's sheet", () => {
  it("reads what the game is, and nothing malformed", () => {
    expect(SHEET).toMatchObject({
      game: "memory_match",
      level: "medium",
      attempts: 3,
      attemptsLeft: 2,
      target: { pairs: 8, maxMoves: 20 },
    });
    expect(gameSheetOf({ ...SHEET_BODY, target: undefined })).toMatchObject({
      target: { game: "memory_match", pairs: 8, maxMoves: 20 },
    });
    expect(gameSheetOf({ ...SHEET_BODY, game: 7 })).toBeUndefined();
    expect(gameSheetOf(null)).toBeUndefined();
  });

  it("reads each field, with its default when missing or of the wrong type", () => {
    const full = {
      attempts: null,
      used: 4,
      attemptsLeft: null,
      passed: true,
      done: true,
      retryAt: "2030-01-01T10:30:00Z",
    };
    expect(gameSheetOf({ ...SHEET_BODY, ...full })).toMatchObject(full);
    expect(
      gameSheetOf({ ...SHEET_BODY, used: "4", passed: "yes", done: 1, retryAt: 5 }),
    ).toMatchObject({ used: 0, passed: false, done: false, retryAt: null });
    expect(gameSheetOf({ ...SHEET_BODY, level: 3 })).toMatchObject({ level: "3" });
    expect(gameSheetOf({ ...SHEET_BODY, engineVersion: "2" })).toMatchObject({
      game: "memory_match",
    });
  });

  it("asks for a newer app, and never says 'failed', for a game this build cannot draw (CTO 3)", () => {
    expect(gameSheetOf({ ...SHEET_BODY, game: "snake", params: {} })).toBe("update");
    expect(gameSheetOf({ ...SHEET_BODY, engineVersion: 2 })).toBe("update");
    expect(
      gameSheetOf({ ...SHEET_BODY, game: "catch", params: LEVELS.catch.easy, target: undefined }),
    ).toMatchObject({ game: "catch", target: { game: "catch", caught: 20, items: 30 } });
    expect(
      gameSheetOf({ ...SHEET_BODY, game: "tap_rush", params: LEVELS.tap_rush.hard }),
    ).toMatchObject({ game: "tap_rush" });
    expect(
      [
        ["memory_match", 1],
        ["slide_puzzle", 2],
        ["catch", 1],
        ["tap_rush", 1],
        ["snake", 1],
        ["constructor", 1],
      ].map(([game, version]) => drawable(String(game), Number(version))),
    ).toEqual([true, false, true, true, false, false]);
  });

  it("offers Play, or says that it is passed, has no attempts left, or when the next try is", () => {
    expect(sheetAction(SHEET, NOW)).toEqual({ kind: "play" });
    expect(sheetAction({ ...SHEET, passed: true }, NOW)).toEqual({ kind: "passed" });
    expect(sheetAction({ ...SHEET, attempts: 1, attemptsLeft: 0 }, NOW)).toEqual({
      kind: "already_played",
    });
    expect(sheetAction({ ...SHEET, attemptsLeft: 0 }, NOW)).toEqual({ kind: "no_attempts" });
    const retryAt = "2030-01-01T10:05:00Z";
    const cooling = { ...SHEET, attempts: null, attemptsLeft: null, retryAt };
    expect(sheetAction(cooling, NOW)).toEqual({ kind: "cooldown", retryAt });
    expect(sheetAction(cooling, Date.parse(retryAt))).toEqual({ kind: "play" });
  });
});

const notNow = (reason: NotNow, language: Language = "en") =>
  notNowOf(tIn(language), reason, language, NOW).text;

const short = (
  result: unknown,
  target: GameTarget,
  attemptsLeft: number | null = 1,
): RoundOver => ({
  kind: "short",
  result,
  target,
  attemptsLeft,
  closed: attemptsLeft === 0,
  ...paidExtrasOf({}),
});

describe("the words of a game", () => {
  it("say the level and the attempts, in both languages with Western digits", () => {
    expect(levelLine(en, "medium")).toBe("Level: Medium");
    expect(levelLine(ar, "hard")).toBe("المستوى: صعب");
    expect(levelLine(en, "legendary")).toBe("Level: legendary");
    expect(attemptsLine(en, SHEET, "en")).toBe("2 of 3 attempts left");
    expect(attemptsLine(ar, SHEET, "ar")).toBe("المحاولات المتبقية: 2 من 3");
    expect(attemptsLine(en, { attempts: null, attemptsLeft: null }, "en")).toBe(
      "Unlimited attempts",
    );
  });

  it("say why there is no Play, and how long it still is until the next try", () => {
    expect(notNow({ kind: "passed" })).toBe("Passed");
    expect(notNow({ kind: "already_played" })).toBe("Already played");
    expect(notNow({ kind: "no_attempts" }, "ar")).toBe("لم تتبقَّ محاولات");
    const cooldown = { kind: "cooldown", retryAt: "2030-01-01T10:05:00Z" } as const;
    expect(notNow(cooldown)).toBe("Next try in 5 minutes");
    expect(notNow(cooldown, "ar")).toBe("المحاولة التالية بعد 5 دقائق");
    expect(isNotNow(cooldown)).toBe(true);
    expect(isNotNow({ kind: "network" })).toBe(false);
  });

  it("put a round that paid nothing in words, what was reached beside what was asked", () => {
    const memory = { game: "memory_match", pairs: 8, maxMoves: 20 } as const;
    expect(overLine(en, short({ pairs: 8, moves: 24 }, memory), "en")).toBe(
      "So close. You found 8 of 8 pairs in 24 moves. Target: Find all 8 pairs in 20 moves or fewer.",
    );
    const slide = { game: "slide_puzzle", seconds: 180 } as const;
    expect(overLine(ar, short({ moves: 31 }, slide), "ar")).toBe(
      "انتهى الوقت. لم تكتمل الصورة بعد. الحركات: 31. المطلوب: أعد ترتيب الصورة خلال 180 ثانية.",
    );
    const caught = short({ caught: 17 }, { game: "catch", caught: 20, items: 30 });
    expect(overLine(en, caught, "en")).toBe("Time's up. So close. You needed 20; you caught 17.");
    expect(overLine(ar, caught, "ar")).toBe("انتهى الوقت. اقتربت! المطلوب 20 والتقطت 17.");
    const scored = short({ score: 25 }, { game: "tap_rush", score: 28, seconds: 30 });
    expect(overLine(en, scored, "en")).toBe("Time's up. So close. You needed 28; you scored 25.");
    expect(overLine(ar, scored, "ar")).toBe("انتهى الوقت. اقتربت! المطلوب 28 وجمعت 25.");
    expect(overLine(en, { kind: "done" }, "en")).toBe("Passed. This quest was already complete.");
    expect(overLine(en, { kind: "refused" }, "en")).toBe("This round couldn't be counted.");
    expect(overLine(en, { kind: "expired" }, "en")).toBe("This round counted as played.");
  });
});

const SIX = { game: "memory_match", pairs: 6, maxMoves: 20 } as const;
const found = (pairs: number) => overWords(en, short({ pairs, moves: 9 }, SIX), "en");
const caughtOf20 = (caught: number) =>
  overWords(en, short({ caught }, { game: "catch", caught: 20, items: 30 }), "en");
const scoredOf28 = (score: number) =>
  overWords(en, short({ score }, { game: "tap_rush", score: 28, seconds: 30 }), "en");

describe("a round whose time ran out", () => {
  it("is called that, and close only from half of the pairs on", () => {
    expect(found(0)).toEqual({
      title: "Time's up",
      line: "You found 0 of 6 pairs in 9 moves. Target: Find all 6 pairs in 20 moves or fewer.",
    });
    expect(found(2).line).not.toContain("close");
    expect(found(3)).toMatchObject({
      title: "Time's up",
      line: expect.stringMatching(/^So close\. You found 3/u),
    });
    expect(overWords(ar, short({ pairs: 0, moves: 0 }, SIX), "ar")).toMatchObject({
      title: "انتهى الوقت",
      line: expect.stringMatching(/^الأزواج: 0 من 6/u),
    });
  });

  it("is told from one that found every pair in too many moves", () => {
    expect(found(6).title).toMatch(/^So close\. You found 6 of 6 pairs/u);
    expect(found(6).line).toBeUndefined();
  });

  it("is as close in the other games as it reached half of what they ask", () => {
    expect(caughtOf20(9)).toEqual({ title: "Time's up", line: "You needed 20; you caught 9." });
    expect(caughtOf20(10).line).toBe("So close. You needed 20; you caught 10.");
    expect(scoredOf28(13).line).toBe("You needed 28; you scored 13.");
    expect(scoredOf28(14).line).toBe("So close. You needed 28; you scored 14.");
  });
});

const roundSaid = (answer: AuthedResult) => roundAnswerOf(answer, "q1", NOW);

describe("a new round", () => {
  it("is read with the server's clock beside the phone's", () => {
    const { questId, offsetMs, ...body } = ROUND;
    expect(offsetMs).toBe(0);
    expect(
      roundAnswerOf(answered({ ...body, serverNow: "2030-01-01T10:00:00Z" }), questId, NOW + 1000),
    ).toEqual({ kind: "round", round: { ...ROUND, offsetMs: -1000 } });
    expect(roundAnswerOf(answered({ roundId: "9" }), "q1", NOW)).toEqual({ kind: "failed" });
    expect(clockOffset("2030-01-01T10:00:00Z", NOW + 2000)).toBe(-2000);
  });

  it("is not given for a reason of the game's own, or for one any quest can have", () => {
    expect(roundSaid(refused(426, "update_required"))).toEqual({ kind: "update" });
    expect(roundSaid(refused(409, "game_refused", { reason: "attempts_used" }))).toEqual({
      kind: "no_attempts",
    });
    expect(roundSaid(refused(409, "game_refused", { reason: "cooldown", retryAt: "x" }))).toEqual({
      kind: "cooldown",
      retryAt: "x",
    });
    expect(roundSaid(refused(409, "game_refused", { reason: "new_reason" }))).toEqual({
      kind: "failed",
    });
    expect(roundSaid(refused(409, "already_completed"))).toEqual({ kind: "limit" });
    expect(roundSaid({ kind: "network" })).toEqual({ kind: "network" });
  });

  it("is asked for with the engines this build carries and the key it is given", async () => {
    const { sent, session } = writing({ kind: "network" });
    await startGameRound(session, "q 1", "key-1");
    expect(sent).toEqual([
      {
        method: "POST",
        path: "/v1/quests/q%201/game-rounds",
        body: { engineVersions: ENGINE_VERSIONS },
        headers: { "idempotency-key": "key-1" },
      },
    ]);
  });
});

describe("a round that was opened and never begun", () => {
  afterEach(() => issuedRounds.clear());

  it("is played before another one is asked for, while all of its time still fits in its window", () => {
    const round = { ...ROUND, sheet: SHEET };
    issuedRounds.set(round.roundId, round);
    const last = Date.parse(ROUND.deadlineAt) - limitOf(ROUND) * 1000;
    expect(unplayedRound("q1", last - 1)).toBe(round);
    expect(unplayedRound("q1", last)).toBeUndefined();
    expect(unplayedRound("q2", NOW)).toBeUndefined();
    // Begun: its board is on the screen, and it cannot be opened a second time.
    issuedRounds.delete(round.roundId);
    expect(unplayedRound("q1", NOW)).toBeUndefined();
  });
});

describe("a round's result", () => {
  const paid = { verdict: "passed", points: 40, result: {} };

  it("is paid, with everything that came with it", () => {
    expect(resultAnswerOf(answered(paid))).toMatchObject({
      kind: "passed",
      points: 40,
      replayed: false,
      levelUp: null,
      bonus: null,
      item: null,
      streakBonus: null,
    });
    expect(
      resultAnswerOf(answered({ ...paid, streakBonus: { points: 10, days: 2 } })),
    ).toMatchObject({ streakBonus: { points: 10, days: 2 } });
    expect(resultAnswerOf(answered({ ...paid, points: 0, replayed: true }))).toMatchObject({
      points: 0,
      replayed: true,
    });
  });

  it("or it is over without points: done before, short of its target, not counted, or too late", () => {
    const target = { game: "memory_match" };
    expect(resultAnswerOf(answered({ verdict: "done" }))).toEqual({ kind: "done" });
    const fell = { verdict: "short", result: { pairs: 3 }, target };
    expect(resultAnswerOf(answered({ ...fell, attemptsLeft: 1, closed: false }))).toMatchObject({
      kind: "short",
      attemptsLeft: 1,
      closed: false,
      bonus: null,
      balance: null,
    });
    expect(resultAnswerOf(answered({ ...fell, attemptsLeft: 0, closed: true }))).toMatchObject({
      attemptsLeft: 0,
      closed: true,
    });
    expect(resultAnswerOf(refused(422, "game_refused", { reason: "impossible" }))).toEqual({
      kind: "refused",
    });
    expect(resultAnswerOf(refused(409, "game_refused", { reason: "expired" }))).toEqual({
      kind: "expired",
    });
    // The server has never heard of it.
    expect(resultAnswerOf(refused(404, "not_found"))).toEqual({ kind: "expired" });
  });

  it.each<[string, AuthedResult, unknown]>([
    ["the connection", { kind: "network" }, { kind: "network" }],
    ["a server that is down", refused(503, "busy", {}, null), { kind: "network" }],
    [
      "everybody's goal",
      refused(403, "quest_not_open", { reason: "community_locked" }),
      { kind: "not_open", reason: "community_locked" },
    ],
    [
      "a membership that rests, in the server's own words",
      refused(403, "enrollment_inactive"),
      { kind: "refused", message: { en: "Error" } },
    ],
    ["too many tries", refused(429, "too_many_attempts"), { kind: "wait" }],
    ["a pause", refused(503, "maintenance"), { kind: "paused" }],
    ["an answer nobody can read", answered({ verdict: "new" }), { kind: "failed" }],
    ["a short one without its target", answered({ verdict: "short" }), { kind: "failed" }],
    ["a sign-in that has ended", { kind: "signed_out" }, { kind: "signed_out" }],
  ])("waits for %s, because the round can still count (Q-180)", (_for, answer, why) => {
    expect(resultAnswerOf(answer)).toMatchObject({ kind: "waits", why });
  });

  it("was the last try when a short one says so, and after any other when the game's sheet does", async () => {
    const target = { game: "memory_match", pairs: 8, maxMoves: 20 } as const;
    const nobody = writing({ kind: "network" });
    const left = (attemptsLeft: number | null) =>
      wasLast(nobody.session, "q1", short({}, target, attemptsLeft));
    expect([await left(0), await left(1), await left(null)]).toEqual([true, false, false]);
    expect(await wasLast(nobody.session, "q1", { kind: "done" })).toBe(false);
    expect(nobody.sent).toEqual([]);

    const sheet = (more: object) => writing(answered({ ...SHEET_BODY, ...more })).session;
    const expired = { kind: "expired" } as const;
    expect(await wasLast(sheet({ attemptsLeft: 0 }), "q1", expired)).toBe(true);
    expect(await wasLast(sheet({ attemptsLeft: 0 }), "q1", { kind: "refused" })).toBe(true);
    expect(await wasLast(sheet({ attemptsLeft: 1 }), "q1", expired)).toBe(false);
    expect(await wasLast(sheet({ attemptsLeft: 0, passed: true }), "q1", expired)).toBe(false);
    expect(await wasLast(nobody.session, "q1", expired)).toBe(false);
  });

  it("was not the last while the last round is still played, on another phone", async () => {
    // An earlier round's result that comes late: the round that runs has used the last try, and can still be won.
    const target = { game: "memory_match" };
    const early = { verdict: "short", result: {}, target, attemptsLeft: 0, closed: false };
    const nobody = writing({ kind: "network" }).session;
    expect(await wasLast(nobody, "q1", resultAnswerOf(answered(early)))).toBe(false);
  });

  it("was the last when it was left too long before its start, although the server still holds it open", async () => {
    const open = { roundId: ROUND.roundId, deadlineAt: ROUND.deadlineAt };
    const { session } = writing(answered({ ...SHEET_BODY, attemptsLeft: 0, open }));
    expect(await wasLast(session, "q1", { kind: "expired" })).toBe(true);
  });

  it("is sent with the inputs and the claim under the round's own key", async () => {
    const { sent, session } = writing(answered({ verdict: "done" }));
    await sendGameResult(session, pendingResultOf(ROUND, DONE, "event", "key-1"));
    expect(sent).toEqual([
      {
        method: "POST",
        path: "/v1/game-rounds/7/result",
        body: DONE,
        headers: { "idempotency-key": "key-1" },
      },
    ]);
  });

  it("can count until its window ends, on the server's clock and not on the phone's", () => {
    const result = pendingResultOf(ROUND, DONE, "event", "key-1");
    const end = Date.parse(ROUND.deadlineAt);
    expect(windowOpen(result, end - 1)).toBe(true);
    expect(windowOpen(result, end)).toBe(false);
    expect(windowOpen({ ...result, offsetMs: 60_000 }, end - 60_000)).toBe(false);
  });
});

describe("the board's gate", () => {
  it("drops every tap the replay would refuse, so the recorded round always replays to the app's own result", () => {
    const params = LEVELS.memory_match.easy;
    let state = memoryMatchV1.start(5, params);
    const recorded: { t: number; card: number }[] = [];
    // Two taps at once, a tap on the same card, a card that is not there, a flip during the mismatch pause.
    for (const input of [
      { t: 0, card: 0 },
      { t: 50, card: 1 },
      { t: 200, card: 0 },
      { t: 300, card: 99 },
      { t: 400, card: 1 },
      { t: 600, card: 2 },
      { t: 900, card: 3 },
    ]) {
      const gated = gateTap(memoryMatchV1, state, input);
      if (gated.accepted) {
        recorded.push(input);
      }
      state = gated.state;
    }
    expect(recorded[0]).toEqual({ t: 0, card: 0 });
    expect(recorded).not.toContainEqual({ t: 50, card: 1 });
    expect(recorded).not.toContainEqual({ t: 300, card: 99 });
    expect(replay(memoryMatchV1, 5, params, recorded)).toEqual({
      result: memoryMatchV1.resultOf(state),
    });
    const slide = slidePuzzleV1.start(5, LEVELS.slide_puzzle.easy);
    expect(gateTap(slidePuzzleV1, slide, { t: 0, tile: 0 })).toEqual({
      accepted: false,
      state: slide,
    });
  });

  it("shows a card's face when found, open, or part of a mismatch on show", () => {
    const state = { matched: [true, false, false, false], open: 2 };
    expect(faceUp(state, 0, null)).toBe(true);
    expect(faceUp(state, 1, null)).toBe(false);
    expect(faceUp(state, 2, null)).toBe(true);
    expect(faceUp(state, 3, [1, 3])).toBe(true);
    expect(faceUp(state, 1, [2, 3])).toBe(false);
  });

  it("counts the round's seconds down to 0 and never below", () => {
    expect(secondsLeftOf(120, 0)).toBe(120);
    expect(secondsLeftOf(120, 999)).toBe(120);
    expect(secondsLeftOf(120, 1000)).toBe(119);
    expect(secondsLeftOf(120, 120_000)).toBe(0);
    expect(secondsLeftOf(120, 200_000)).toBe(0);
  });
});
