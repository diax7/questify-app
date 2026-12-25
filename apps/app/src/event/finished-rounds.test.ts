import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFinishedRounds } from "#src/event/finished-rounds.ts";
import type { PendingResult, ResultAnswer } from "#src/event/games.ts";
import { paidExtrasOf } from "#src/event/quests-api.ts";

const START = Date.parse("2030-01-01T10:00:00Z");
const MINUTE = 60_000;

const RESULT: PendingResult = {
  eventId: "e1",
  questId: "q1",
  roundId: "7",
  key: "k1",
  inputs: [],
  claimed: {},
  deadlineAt: "2030-01-01T10:12:00Z",
  offsetMs: 0,
};
const PASSED: ResultAnswer = { kind: "passed", points: 40, result: {}, ...paidExtrasOf({}) };
const LOST: ResultAnswer = { kind: "waits", why: { kind: "network" } };
/** As it is told once somebody looks: the player's numbers in it can be old ones by then. */
const LATER = { ...PASSED, late: true };

/** What the phone keeps while the app is closed. */
function phone(...kept: PendingResult[]) {
  let on = kept;
  return {
    kept: () => on,
    read: async () => on,
    write: (results: readonly PendingResult[]) => {
      on = [...results];
    },
  };
}

/** The rounds with a server that answers what the test says next, and the two signs that a try is worth it. */
const world = (...answers: ResultAnswer[]) => worldOn(phone(), ...answers);
function worldOn(kept: ReturnType<typeof phone>, ...answers: ResultAnswer[]) {
  const sent: PendingResult[] = [];
  const signs = new Set<() => void>();
  const rounds = createFinishedRounds({
    kept,
    send: async (result) => {
      sent.push(result);
      return answers.shift() ?? LOST;
    },
    onReturn: (again) => {
      signs.add(again);
      return () => signs.delete(again);
    },
  });
  const comesBack = async () => {
    for (const again of signs) again();
    await vi.advanceTimersByTimeAsync(0);
  };
  return { rounds, sent, signs, comesBack };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
});
afterEach(() => vi.useRealTimers());

const passes = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe("a finished round", () => {
  it("is sent at once, and who looks at its quest hears how it ended", async () => {
    const { rounds, sent, signs } = world(PASSED);
    const heard: ResultAnswer[] = [];
    rounds.watch("q1", (answer) => heard.push(answer));
    rounds.keep(RESULT);
    expect(rounds.of("q1")).toMatchObject({ sending: true, held: null });
    await passes(0);
    expect(heard).toEqual([PASSED]);
    expect(sent).toEqual([RESULT]);
    expect(rounds.of("q1")).toBeUndefined();
    expect(rounds.paid()).toEqual([]);
    // Nothing is left to do, so nothing goes on in the background.
    await passes(MINUTE);
    expect(signs.size).toBe(0);
  });

  it.each([
    ["a quest that waits for a community goal", { kind: "not_open", reason: "community_locked" }],
    ["a membership that rests", { kind: "refused", code: "enrollment_inactive", message: null }],
    ["a pause", { kind: "paused", problem: null }],
    ["a lost connection", { kind: "network" }],
    ["an answer nobody can read", { kind: "failed" }],
  ] as const)(
    "waits through %s and is sent again with the same key until it counts",
    async (_what, why) => {
      const waits: ResultAnswer = { kind: "waits", why };
      const { rounds, sent } = world(waits, waits, PASSED);
      const heard: ResultAnswer[] = [];
      rounds.watch("q1", (said) => heard.push(said));
      rounds.keep(RESULT);
      await passes(0);
      expect(rounds.of("q1")).toMatchObject({ sending: false, held: why });
      await passes(3 * MINUTE);
      expect(sent.map(({ key }) => key)).toEqual(["k1", "k1", "k1"]);
      expect(heard).toEqual([PASSED]);
    },
  );

  it("never asks more often than the server takes: 20 in ten minutes from one player", async () => {
    const { rounds, sent } = world();
    rounds.keep(RESULT);
    await passes(10 * MINUTE);
    expect(sent.length).toBeGreaterThan(5);
    expect(sent.length).toBeLessThanOrEqual(11);
  });

  it("is over when its window closes, and says so", async () => {
    const { rounds, sent, signs } = world();
    const heard: ResultAnswer[] = [];
    rounds.watch("q1", (answer) => heard.push(answer));
    rounds.keep(RESULT);
    await passes(13 * MINUTE);
    expect(heard).toEqual([{ kind: "expired" }]);
    expect(rounds.of("q1")).toBeUndefined();
    const tries = sent.length;
    await passes(5 * MINUTE);
    expect(sent).toHaveLength(tries);
    expect(signs.size).toBe(0);
  });

  it("goes out again as soon as the connection is back, once for two signs that come together", async () => {
    const { rounds, sent, comesBack } = world(LOST, LOST, PASSED);
    rounds.keep(RESULT);
    await passes(10_000);
    await comesBack();
    await comesBack();
    expect(sent).toHaveLength(2);
  });

  it("goes out when a person asks for it, but never twice at a time", async () => {
    const { rounds, sent } = world(LOST);
    rounds.keep(RESULT);
    rounds.again("q1");
    expect(sent).toHaveLength(1);
    await passes(0);
    rounds.again("q1");
    rounds.again("q1");
    expect(sent).toHaveLength(2);
  });

  it("that is paid while nobody looks waits for the next page of its quest, and is shown once", async () => {
    const { rounds } = world(PASSED);
    rounds.keep(RESULT);
    await passes(0);
    expect(rounds.paid()).toEqual([{ result: RESULT, answer: LATER }]);
    const heard: ResultAnswer[] = [];
    rounds.watch("q1", (answer) => heard.push(answer))();
    rounds.watch("q1", (answer) => heard.push(answer));
    expect(heard).toEqual([LATER]);
    expect(rounds.paid()).toEqual([]);
  });

  it("that is paid while nobody looks can be shown elsewhere too", async () => {
    const { rounds } = world(PASSED);
    const drawn = vi.fn();
    rounds.keep(RESULT);
    await passes(0);
    rounds.subscribe(drawn);
    const [round] = rounds.paid();
    if (round !== undefined) rounds.shown(round);
    expect(rounds.paid()).toEqual([]);
    expect(drawn).toHaveBeenCalledOnce();
  });

  it("that did not make it while nobody looked says so on the next page of its quest, once", async () => {
    const { rounds } = world({ kind: "refused" });
    rounds.keep(RESULT);
    await passes(0);
    expect(rounds.of("q1")).toBeUndefined();
    expect(rounds.paid()).toEqual([]);
    const heard: ResultAnswer[] = [];
    rounds.watch("q2", (answer) => heard.push(answer));
    expect(heard).toEqual([]);
    rounds.watch("q1", (answer) => heard.push(answer))();
    rounds.watch("q1", (answer) => heard.push(answer));
    expect(heard).toEqual([{ kind: "refused", late: true }]);
  });

  it("says nothing of an earlier one once another was played, or somebody else signed in", async () => {
    const heard = vi.fn();
    const played = world({ kind: "refused" }, LOST);
    played.rounds.keep(RESULT);
    await passes(0);
    played.rounds.keep({ ...RESULT, roundId: "8", key: "k2" });
    played.rounds.watch("q1", heard);
    const left = world({ kind: "refused" });
    left.rounds.keep(RESULT);
    await passes(0);
    left.rounds.empty();
    left.rounds.watch("q1", heard);
    expect(heard).not.toHaveBeenCalled();
  });

  it("goes out again as somebody opens its quest, unless that has just been tried", async () => {
    const { rounds, sent } = world(LOST, PASSED);
    const heard: ResultAnswer[] = [];
    rounds.keep(RESULT);
    await passes(0);
    rounds.watch("q1", (answer) => heard.push(answer))();
    expect(sent).toHaveLength(1);
    await passes(6_000);
    rounds.watch("q1", (answer) => heard.push(answer));
    await passes(0);
    expect(sent.map(({ key }) => key)).toEqual(["k1", "k1"]);
    expect(heard).toEqual([PASSED]);
  });

  it("belongs to who played it: after a sign-out nothing is sent, and a late answer changes nothing", async () => {
    const { rounds, sent, signs } = world(PASSED);
    rounds.keep(RESULT);
    rounds.empty();
    await passes(5 * MINUTE);
    expect(sent).toHaveLength(1);
    expect(rounds.of("q1")).toBeUndefined();
    expect(rounds.paid()).toEqual([]);
    expect(signs.size).toBe(0);
  });
});

describe("a finished round and a closed app (ADR-881)", () => {
  const OTHER: PendingResult = { ...RESULT, questId: "q2", roundId: "8", key: "k2" };

  it("goes out after the next start with the same key, and its seal comes", async () => {
    const mine = phone();
    const before = worldOn(mine);
    before.rounds.keep(RESULT);
    await passes(0);
    expect(mine.kept()).toEqual([RESULT]);
    before.rounds.empty();

    const after = worldOn(mine, PASSED);
    await after.rounds.recall();
    await passes(0);
    expect(after.sent).toEqual([RESULT]);
    expect(after.rounds.paid()).toEqual([{ result: RESULT, answer: LATER }]);
  });

  it("is kept until its player has seen the end, and then no longer", async () => {
    const mine = phone();
    const { rounds } = worldOn(mine, PASSED);
    rounds.keep(RESULT);
    await passes(0);
    // Paid while nobody looked: closed now, the app asks once more and is told the same.
    expect(mine.kept()).toEqual([RESULT]);
    rounds.watch("q1", () => undefined);
    expect(mine.kept()).toEqual([]);
  });

  it("is not kept once it was refused or its quest was on the screen", async () => {
    const mine = phone();
    const { rounds } = worldOn(mine, { kind: "refused" }, PASSED);
    rounds.keep(RESULT);
    await passes(0);
    rounds.watch("q2", () => undefined);
    rounds.keep(OTHER);
    await passes(0);
    expect(mine.kept()).toEqual([]);
  });

  it("stays beside one that is played before the phone was asked", async () => {
    const mine = phone(RESULT);
    const { rounds, sent } = worldOn(mine);
    rounds.keep(OTHER);
    await passes(0);
    expect(mine.kept()).toEqual([RESULT, OTHER]);
    expect(sent.map(({ key }) => key)).toEqual(["k2", "k1"]);
  });

  it("is forgotten when its window closed meanwhile", async () => {
    const mine = phone(RESULT);
    vi.setSystemTime(START + 13 * MINUTE);
    const { rounds, sent, signs } = worldOn(mine);
    await rounds.recall();
    expect(sent).toEqual([]);
    expect(mine.kept()).toEqual([]);
    expect(signs.size).toBe(0);
  });

  it("is asked for once: what was counted meanwhile does not come back", async () => {
    const mine = phone(RESULT);
    const { rounds, sent } = worldOn(mine, PASSED);
    await Promise.all([rounds.recall(), rounds.recall()]);
    await passes(0);
    await rounds.recall();
    expect(sent).toHaveLength(1);
  });

  it("never reaches the next player: a sign-out while it is read ends it", async () => {
    const { rounds, sent } = worldOn(phone(RESULT));
    const reading = rounds.recall();
    rounds.empty();
    await reading;
    await passes(MINUTE);
    expect(sent).toEqual([]);
    expect(rounds.of("q1")).toBeUndefined();
  });
});
