import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AuthedResult } from "#src/api/session.ts";
import { balanceOf, emptyPurses, noteBalance } from "#src/event/purse.ts";
import { firstPurse, firstPurseAgain, renewPurse } from "#src/event/purse-read.ts";
import { emptyQuestLists, noteQuests } from "#src/event/quest-list.ts";
import { fetchQuests, type Category, type Quest } from "#src/event/quests-api.ts";
import { answered, refused } from "#src/testing/answers.ts";
import { aHome } from "#src/testing/home.ts";
import { aList, aQuest, aStage } from "#src/testing/quests.ts";

const EVENT = "event-1";
const list = (photo: Partial<Quest> = {}, rules: Partial<Category> = {}) =>
  aList(aStage("souk", [aQuest("photo", { points: 40, ...photo }), aQuest("lamp")], rules));
const APPROVED: Partial<Quest> = { state: "done", done: 1, earned: 40 };
const home = (balance: number, fields?: object) => answered(aHome(balance, fields));

/** A server whose Home answers when the test says so; `asks` are its calls that still wait, the oldest first. */
function aServer() {
  const asks: ((answer: AuthedResult) => void)[] = [];
  let now = list();
  const session = {
    request: ({ path }: Readonly<{ path: string }>): Promise<AuthedResult> =>
      path.endsWith("/home")
        ? new Promise((resolve) => asks.push(resolve))
        : Promise.resolve(answered(now)),
  };
  return {
    asks,
    session,
    /** Any screen reads the list, which says this now. */
    says: async (view: ReturnType<typeof list>) => {
      now = view;
      await fetchQuests(session as never, EVENT);
    },
    answers: async (which: number, answer: AuthedResult) => {
      asks[which]?.(answer);
      await new Promise((settled) => setTimeout(settled));
    },
  };
}

beforeEach(() => {
  noteQuests(EVENT, list());
  noteBalance(EVENT, 120);
});
afterEach(() => {
  emptyPurses();
  emptyQuestLists();
});

describe("the purse after a payment only the quest list tells of", () => {
  it("has the server's number: the phone works out none of its own", async () => {
    const { says, answers } = aServer();
    await says(list(APPROVED));
    expect(balanceOf(EVENT)).toBe(120);
    // 40 for the photo, and 13 went at the prize desk meanwhile.
    await answers(0, home(147));
    expect(balanceOf(EVENT)).toBe(147);
  });

  it("follows the bonus of a stage, and what was taken back", async () => {
    const { asks, says, answers } = aServer();
    const bonus = { points: 50, earned: 50, settled: true, item: null };
    await says(list(APPROVED, { bonus }));
    await answers(0, home(210));
    expect([balanceOf(EVENT), asks.length]).toEqual([210, 1]);
    await says(list({}, { bonus }));
    await answers(1, home(170));
    expect(balanceOf(EVENT)).toBe(170);
  });

  it("is left alone by a list that knows of no other payment, and never opened where there is none", async () => {
    const { asks, says } = aServer();
    await says(list({ state: "locked", waiting: 1 }));
    expect(asks).toHaveLength(0);
    emptyPurses();
    await says(list(APPROVED));
    expect(asks).toHaveLength(0);
    expect(balanceOf(EVENT)).toBeNull();
  });

  it("is read again with the next list when its answer was lost", async () => {
    const { asks, says, answers } = aServer();
    await says(list(APPROVED));
    await answers(0, refused(503, "busy"));
    expect(balanceOf(EVENT)).toBe(120);
    await says(list(APPROVED));
    await answers(1, home(160));
    expect(balanceOf(EVENT)).toBe(160);
    await says(list(APPROVED));
    expect(asks).toHaveLength(2);
  });

  it("goes with the shop once that has closed, and is asked for once only where the server says no", async () => {
    const { asks, says, answers } = aServer();
    await says(list(APPROVED));
    await answers(0, refused(403, "not_a_member"));
    await says(list(APPROVED));
    expect([balanceOf(EVENT), asks.length]).toEqual([120, 1]);
    const shopWindow = { state: "closed", closesAt: null, deskEndsAt: null };
    await says(list());
    await answers(1, home(120, { shopWindow }));
    expect(balanceOf(EVENT)).toBeNull();
  });

  it("keeps a number that is newer than the one on its way", async () => {
    const { says, answers } = aServer();
    await says(list(APPROVED));
    // Another quest was finished on this phone, and its answer said the balance.
    noteBalance(EVENT, 200);
    await answers(0, home(160));
    expect(balanceOf(EVENT)).toBe(200);
    // Two were paid one after the other, and the first read comes last.
    await says(list({ ...APPROVED, earned: 80 }));
    await says(list({ ...APPROVED, earned: 90 }));
    await answers(2, home(250));
    await answers(1, home(240));
    expect(balanceOf(EVENT)).toBe(250);
  });

  it("is read also when a stage has started again and paid the same as the day before", async () => {
    const { says, answers } = aServer();
    noteQuests(EVENT, list(APPROVED, { resetsAt: "2026-12-25T21:00:00.000Z" }));
    await says(list(APPROVED, { resetsAt: "2026-12-26T21:00:00.000Z" }));
    await answers(0, home(160));
    expect(balanceOf(EVENT)).toBe(160);
  });
});

describe("the purse of a visit that begins where no Home is read", () => {
  beforeEach(() => {
    emptyPurses();
    emptyQuestLists();
  });

  it("is asked for again with the first list there is, once the read before it was lost", async () => {
    const { asks, session, says, answers } = aServer();
    firstPurse(session as never, EVENT);
    await answers(0, { kind: "network" } as AuthedResult);
    await says(list());
    await answers(1, home(140));
    expect([balanceOf(EVENT), asks.length]).toEqual([140, 2]);
  });

  it("is not asked for twice while its answer is on its way", async () => {
    const { asks, session, says, answers } = aServer();
    firstPurse(session as never, EVENT);
    await says(list());
    await says(list());
    expect(asks).toHaveLength(1);
    await answers(0, home(140));
    expect(balanceOf(EVENT)).toBe(140);
  });

  it("has a payment in it that was faster than the first read, and is not asked for after one that was not", async () => {
    const { asks, session, answers } = aServer();
    firstPurse(session as never, EVENT);
    firstPurseAgain(session as never, EVENT);
    await answers(0, home(120));
    expect(balanceOf(EVENT)).toBeNull();
    await answers(1, home(180));
    expect(balanceOf(EVENT)).toBe(180);
    firstPurseAgain(session as never, EVENT);
    expect(asks).toHaveLength(2);
  });
});

describe("the purse after a payment at the prize desk", () => {
  it("is asked for, once more with the next list when that was lost, and never where there is none", async () => {
    const { asks, session, says, answers } = aServer();
    renewPurse(session as never, EVENT);
    await answers(0, refused(503, "busy"));
    expect(balanceOf(EVENT)).toBe(120);
    await says(list());
    await answers(1, home(80));
    expect(balanceOf(EVENT)).toBe(80);
    emptyPurses();
    renewPurse(session as never, EVENT);
    expect(asks).toHaveLength(2);
  });
});
