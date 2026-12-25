import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOBODY_ANSWERS, keysOf, newEvening, server } from "#src/testing/operator.ts";
import { answered, refused } from "#src/testing/answers.ts";
import { holdClock, router } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import type { Say } from "#src/operator/use-answer.tsx";

const { useAward } = await import("#src/operator/use-award.ts");

const SENT = /operator\/award$/u;
const FORM = {
  capEach: 200,
  capDay: 500,
  leftToday: 450,
  live: true,
  quests: [
    { id: "lantern", title: { ar: "الفانوس", en: "Lantern" }, points: 150, type: "challenge" },
  ],
};
const SARA = {
  found: { enrollmentId: "e1", username: "Sara_88", avatar: "fox", active: true, fullName: null },
  player: { username: "Sara_88", avatar: "fox", fullName: null },
};

async function counter(quest?: string) {
  const desk = { award: answered({ points: 50, balance: 90 }), form: FORM };
  server.says = ({ path }) => (SENT.test(path) ? desk.award : answered(desk.form));
  const say = vi.fn<Say>();
  const hook = await runHook(() => useAward(quest, say));
  await hook.does(() => hook.now().setWho(SARA));
  return { desk, say, hook, award: () => hook.does(() => hook.now().award(SARA)) };
}

beforeEach(() => {
  newEvening();
  router.back.mockReset();
  router.canGoBack.mockReturnValue(true);
});

describe("points by hand (FR-308 to FR-310)", () => {
  it("asks again under the same key after no answer, so the player is never paid twice", async () => {
    const { desk, say, hook, award } = await counter();
    await hook.does(() => hook.now().change({ points: "50", reason: "Helped out" }));
    desk.award = NOBODY_ANSWERS;
    await award();
    expect(say).toHaveBeenLastCalledWith({ look: "lost", word: "crew.notSaved" });
    expect(hook.now()).toMatchObject({ busy: false, who: SARA });
    desk.award = answered({ points: 50, balance: 90 });
    await award();
    const [first, second] = server.sent(SENT);
    expect(second).toEqual(first);
    expect(keysOf([second!])).toEqual([expect.any(String)]);

    // The same again later is meant: it is a new award.
    await award();
    const third = server.sent(SENT)[2]!;
    expect(third.body).toEqual(first?.body);
    expect(keysOf([third])).not.toEqual(keysOf([first!]));
    await hook.leaves();
  });

  it("offers no list of quests where there is none to give", async () => {
    const { desk, hook } = await counter("closed quest");
    expect(hook.now().draft.mode).toBe("quest");
    desk.form = { ...FORM, quests: [] };
    await hook.does(() => hook.now().page.retry());
    expect(hook.now().draft.mode).toBe("points");
    await hook.leaves();
  });

  it("is ready for the next person after the answer, and only then", async () => {
    const { say, hook, award } = await counter();
    await hook.does(() => hook.now().change({ points: "50", reason: "Helped out" }));
    await award();
    const [result, next] = say.mock.lastCall!;
    expect(result).toMatchObject({ look: "green", player: SARA.player });
    expect(hook.now().who).toBe(SARA);
    await hook.does(() => next?.());
    expect(hook.now()).toMatchObject({ who: null, draft: { points: "", reason: "" } });
    expect(router.back).not.toHaveBeenCalled();
    await hook.leaves();
  });

  it("starts from the station the operator came from, and leads back to its camera", async () => {
    const { say, hook, award } = await counter("lantern");
    expect(hook.now().draft).toMatchObject({ mode: "quest", questId: "lantern" });
    await award();
    expect(server.sent(SENT)[0]?.body).toEqual({
      eventId: "event",
      enrollmentId: "e1",
      questId: "lantern",
      reason: "crew.awardScan",
    });
    await hook.does(() => say.mock.lastCall![1]?.());
    expect(router.back).toHaveBeenCalledOnce();
    await hook.leaves();
  });

  it("names the limit it would cross, and keeps what was typed", async () => {
    const { desk, say, hook, award } = await counter();
    await hook.does(() => hook.now().change({ points: "190", reason: "Helped out" }));
    desk.award = refused(409, "over_cap", { cap: "day", limit: 500, left: 40 });
    await award();
    const [result, next] = say.mock.lastCall!;
    expect(result.look).toBe("red");
    expect(result.word).toContain('"left":"40"');
    expect(next).toBeUndefined();
    expect(hook.now().draft.points).toBe("190");
    await hook.leaves();
  });

  it("reads a quest they already have as done before, not as a fault", async () => {
    const { desk, say, hook, award } = await counter("lantern");
    desk.award = refused(409, "already_completed");
    await award();
    expect(say).toHaveBeenLastCalledWith({
      look: "orange",
      word: "operator.orange",
      player: SARA.player,
    });
    await hook.leaves();
  });
});

const passes = (ms: number) => () => vi.advanceTimersByTimeAsync(ms);

/** Fifty points for Sara went out, and nobody answered. */
async function unanswered() {
  const at = await counter();
  await at.hook.does(() => at.hook.now().change({ points: "50", reason: "Helped out" }));
  at.desk.award = NOBODY_ANSWERS;
  await at.award();
  expect(at.say).toHaveBeenLastCalledWith({ look: "lost", word: "crew.notSaved" });
  return at;
}

describe("an award that got no answer", () => {
  beforeEach(() => void holdClock());
  afterEach(() => void vi.useRealTimers());
  it("lets a changed amount wait, and says that the first one was saved when the day's total shows it", async () => {
    const { desk, say, hook } = await unanswered();
    expect(hook.now().waits).toBe(false);
    await hook.does(() => hook.now().change({ points: "60" }));
    expect(hook.now().waits).toBe(true);

    desk.form = { ...FORM, leftToday: 400 };
    await hook.does(passes(2_000));
    const [result] = say.mock.lastCall!;
    expect(result).toMatchObject({ look: "green", player: SARA.player });
    expect(result.word).toContain('"points":"50"');
    expect(hook.now()).toMatchObject({ waits: false, draft: { points: "60" } });
    const asked = server.asked.length;
    await hook.does(passes(20_000));
    expect(server.asked).toHaveLength(asked);
    expect(say).toHaveBeenCalledTimes(2);
    await hook.leaves();
  });

  it("is free to be changed once the total shows that nothing was saved", async () => {
    const { say, hook } = await unanswered();
    await hook.does(() => hook.now().change({ points: "60" }));
    await hook.does(passes(2_000));
    expect(hook.now().waits).toBe(false);
    expect(say).toHaveBeenCalledOnce();
    await hook.leaves();
  });

  it("is the same award when it is confirmed once more before its late answer was seen", async () => {
    const { desk, say, hook, award } = await unanswered();
    desk.form = { ...FORM, leftToday: 400 };
    await hook.does(passes(2_000));
    desk.award = answered({ points: 50, balance: 90 });
    await award();
    const [first, second] = keysOf(server.sent(SENT));
    expect(second).toBe(first);
    // Seen and tapped away: whoever gives fifty again means it.
    await hook.does(() => say.mock.lastCall![1]?.());
    expect(hook.now()).toMatchObject({ who: null, draft: { points: "" } });
    await hook.leaves();
  });

  it("is still open when the next try is turned away at a door: same key, and a changed amount waits", async () => {
    const { desk, say, hook, award } = await unanswered();
    desk.award = refused(429, "too_many_requests");
    await award();
    expect(say).toHaveBeenLastCalledWith({ look: "red", word: "Error" });
    await hook.does(() => hook.now().change({ points: "60" }));
    expect(hook.now().waits).toBe(true);

    await hook.does(() => hook.now().change({ points: "50" }));
    desk.award = answered({ points: 50, balance: 90 });
    await award();
    const sent = server.sent(SENT);
    expect(sent).toHaveLength(3);
    expect(new Set(keysOf(sent)).size).toBe(1);
    await hook.leaves();
  });

  it("goes by the total before the first try, however often it is sent again", async () => {
    const { desk, say, hook, award } = await unanswered();
    desk.form = { ...FORM, leftToday: 400 };
    await hook.does(() => hook.now().page.retry());
    await award();
    await hook.does(passes(2_000));
    expect(say.mock.lastCall![0]).toMatchObject({ look: "green" });
    await hook.leaves();
  });
});
