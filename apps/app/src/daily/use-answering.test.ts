import { newPhone, player, server } from "#src/testing/outside.ts";
import { answered, refused } from "#src/testing/answers.ts";
import { runHook } from "#src/testing/run-hook.ts";
import type { DailyAnswerReply, DailyChallenge, OwnDaily } from "@questify/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthedResult } from "#src/api/session.ts";
import { withAnswer } from "#src/daily/daily-state.ts";

const { useAnswering } = await import("#src/daily/use-answering.ts");

const ANSWERS = "/v1/me/daily/challenge/answers";
const said = { ar: "نص", en: "Text" };
const period = { startsOn: "2026-12-24", endsOn: "2026-12-24" };
const challengeOf = (id: number): DailyChallenge => ({
  id,
  period,
  sponsor: null,
  questions: [1, 2, 3].map((position) => ({
    id: `7d1d2a4e-2c0f-4a35-9a51-0f3a2a6b9c1${position}`,
    position,
    prompt: said,
    options: [said, said],
    answered: null,
  })),
  finished: null,
});
const reply = (position: number): DailyAnswerReply => ({
  answer: { position, choice: 2, correct: true, right: 2 },
  finished: null,
  levelUp: null,
  dailyStreak: null,
  replayed: false,
});

/** The page of a challenge, whose answers are on their way until `arrives`. */
async function play() {
  const page = { challenge: challengeOf(4) };
  let arrive: ((answer: AuthedResult) => void) | undefined;
  server.says[ANSWERS] = () => new Promise((done) => (arrive = done));
  const load = vi.fn(async () => undefined);
  const update = (change: (games: OwnDaily) => OwnDaily) => {
    page.challenge = change({ challenge: page.challenge, word: null }).challenge ?? page.challenge;
  };
  const read = { daily: null, failed: false, pulling: false, pull: () => undefined, load, update };
  const hook = await runHook(() => useAnswering(read, page.challenge));
  return {
    ...hook,
    page,
    load,
    chooses: (position: number) =>
      hook.does(() => void hook.now().choose(page.challenge.questions[position - 1]!, 2)),
    arrives: (answer: AuthedResult) => hook.does(() => arrive?.(answer)),
  };
}

beforeEach(() => {
  newPhone();
  player.has();
});

describe("the question on the page", () => {
  it("stays there from the tap until its answer has been looked at", async () => {
    const hook = await play();
    await hook.chooses(1);
    expect(hook.now()).toMatchObject({ pending: 1, sent: 2 });
    // The app was left and is back: a read knows the answer before its reply has come.
    hook.page.challenge = withAnswer(hook.page.challenge, reply(1));
    await hook.draws();
    expect(hook.now().pending).toBe(1);
    await hook.arrives(answered(reply(1)));
    expect(hook.now()).toMatchObject({ pending: 1, sent: null, notice: null });
    await hook.does(() => hook.now().next());
    expect(hook.now().pending).toBeNull();
    await hook.leaves();
  });

  it("is the first one of a new challenge, whatever was looked at in the last", async () => {
    const hook = await play();
    await hook.chooses(2);
    await hook.arrives(answered(reply(2)));
    expect(hook.now().pending).toBe(2);
    hook.page.challenge = challengeOf(5);
    await hook.draws();
    expect(hook.now().pending).toBeNull();
    await hook.leaves();
  });

  it("is open again, with Questify's own words, when play is paused", async () => {
    const paused = { ar: "نعود قريبا", en: "Back soon" };
    const hook = await play();
    await hook.chooses(1);
    await hook.arrives(refused(503, "maintenance", { scope: "platform" }, paused));
    expect(hook.now()).toMatchObject({ pending: null, sent: null, notice: paused });
    expect(hook.load).not.toHaveBeenCalled();
    await hook.leaves();
  });
});
