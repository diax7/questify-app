import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthedResult } from "#src/api/session.ts";
import { NOTHING_WON, type Paid } from "#src/event/award.ts";
import { emptyPlaces, noteRank, rankOf } from "#src/event/place.ts";
import { balanceOf, emptyPurses, noteBalance } from "#src/event/purse.ts";
import { firstPurse } from "#src/event/purse-read.ts";
import { emptyQuestLists, inTurn, noteQuests, questsOf } from "#src/event/quest-list.ts";
import { paidExtrasOf, type Quest, type QuestsView } from "#src/event/quests-api.ts";
import { onCompletion } from "#src/questify/completion-signal.ts";
import {
  DECIDE_BY_MS,
  NAME_BY_MS,
  follow,
  leadsTo,
  type Receipt,
  type Taken,
} from "#src/seal/follow.ts";
import { answered, refused } from "#src/testing/answers.ts";
import { aHome } from "#src/testing/home.ts";
import { aList, aQuest, aStage } from "#src/testing/quests.ts";

const EVENT = "event-1";
const gate = aQuest("gate", { points: 60 });
const palm = aQuest("palm");
const lamp = aQuest("lamp");
const held = aList(aStage("souk", [gate, palm, lamp]));
const gateDone: Partial<Quest> = { state: "done", done: 1 };
const palmDone = aQuest("palm", { state: "done", done: 1 });

const paid = (body: Record<string, unknown> = {}): Paid => ({
  ...paidExtrasOf({ balance: 180, rank: 6, ...body }),
  points: 60,
});
/** The list as the server sends it after the quest: `gate` done, and the next one named. */
const after = (upNextId: string | null): QuestsView => ({
  ...aList(aStage("souk", [aQuest("gate", { points: 60, ...gateDone }), palm, lamp])),
  upNextId,
});

/** Follows an answer against a list that arrives when the test says so; `seen` is everything the screen was shown. */
function followed(receipt: Partial<Receipt> = {}) {
  const waiting: ((answer: AuthedResult) => void)[] = [];
  const session = {
    request: () => new Promise<AuthedResult>((resolve) => waiting.push(resolve)),
  };
  const arrive = async (answer: AuthedResult) => {
    waiting.pop()?.(answer);
    await vi.advanceTimersByTimeAsync(0);
  };
  const seen: Taken[] = [];
  const leave = follow(
    session,
    EVENT,
    { questId: "gate", quest: gate, answer: paid(), ...receipt },
    (taken) => seen.push(taken),
  );
  return {
    seen,
    leave,
    now: () => seen.at(-1) as Taken,
    list: (view: QuestsView) => arrive(answered(view)),
    noList: () => arrive(refused(503, "busy")),
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  noteQuests(EVENT, held);
  noteBalance(EVENT, 120);
  noteRank(EVENT, 9);
});
afterEach(() => {
  vi.useRealTimers();
  emptyPurses();
  emptyPlaces();
  emptyQuestLists();
});

describe("what a paying answer leaves on the phone", () => {
  it("is the new balance and place at once, with the old ones on the award", async () => {
    const { now, list } = followed();
    expect([balanceOf(EVENT), rankOf(EVENT)]).toEqual([180, 6]);
    await list(after("lamp"));
    expect(now().award).toMatchObject({ balance: 180, rank: 6, before: { balance: 120, rank: 9 } });
  });

  it("is in the purse also when the first read of it is slower than the payment", async () => {
    emptyPurses();
    const homes: ((answer: AuthedResult) => void)[] = [];
    const session = {
      request: ({ path }: Readonly<{ path: string }>) =>
        path.endsWith("/home")
          ? new Promise<AuthedResult>((resolve) => homes.push(resolve))
          : Promise.resolve(answered(after("lamp"))),
    };
    firstPurse(session as never, EVENT);
    follow(session as never, EVENT, { questId: "gate", quest: gate, answer: paid() }, vi.fn());
    // The first one was made before the payment, the second one after it.
    for (const [which, balance] of [120, 180].entries()) {
      homes[which]?.(answered(aHome(balance)));
      await vi.advanceTimersByTimeAsync(0);
    }
    expect([balanceOf(EVENT), homes.length]).toEqual([180, 2]);
  });

  it("never opens a purse the event does not show, and forgets nothing the answer leaves out", () => {
    emptyPurses();
    followed();
    expect(balanceOf(EVENT)).toBeNull();
    noteBalance(EVENT, 120);
    followed({ answer: paid({ balance: undefined, rank: null }) });
    expect([balanceOf(EVENT), rankOf(EVENT)]).toEqual([120, 6]);
  });

  it("leaves out the numbers of an answer told later once something else was paid", async () => {
    const bonus = { points: 50, category: { ar: null, en: "souk" } };
    const late = { ...paid({ balance: 230, bonus }), late: true };
    followed({ answer: late });
    expect([balanceOf(EVENT), rankOf(EVENT)]).toEqual([230, 6]);
    // Now the phone knows of a payment that came after it.
    noteBalance(EVENT, 265);
    noteRank(EVENT, 4);
    const { now, list } = followed({ answer: late });
    await list(after("lamp"));
    expect([balanceOf(EVENT), rankOf(EVENT)]).toEqual([265, 4]);
    expect(now().award).toMatchObject({ points: 60, balance: null, rank: null });
  });

  it("is kept when the player has left the screen, the new list too", async () => {
    const { seen, leave, list } = followed({ quest: undefined, questId: "new" } as never);
    leave();
    const named = aList(aStage("souk", [aQuest("new", gateDone), palm]));
    await list(named);
    expect(seen).toEqual([]);
    expect(balanceOf(EVENT)).toBe(180);
    expect(questsOf(EVENT)?.categories[0]?.quests.map(({ id }) => id)).toEqual(["new", "palm"]);
  });

  it("keeps a list out that was asked for before it, also on a phone that holds none yet", async () => {
    emptyQuestLists();
    const early = inTurn(EVENT);
    const { noList } = followed();
    await noList();
    early(held);
    expect(questsOf(EVENT)).toBeNull();
  });

  it("asks for the level and the achievements after a won quest only", () => {
    const heard = vi.fn();
    const stop = onCompletion(heard);
    followed();
    expect(heard).toHaveBeenCalledTimes(1);
    followed({ answer: { ...paid(), waiting: true } });
    followed({ answer: { ...paid({ replayed: true }), points: 0 } });
    expect(heard).toHaveBeenCalledTimes(1);
    stop();
  });
});

describe("the way on", () => {
  it("is the quest the server names, and nothing is shown before it is known", async () => {
    const { seen, now, list } = followed();
    await vi.advanceTimersByTimeAsync(DECIDE_BY_MS - 1);
    expect(seen).toEqual([]);
    await list(after("lamp"));
    expect(now()).toMatchObject({ award: { points: 60 }, ahead: { quest: { id: "lamp" } } });
    await vi.advanceTimersByTimeAsync(NAME_BY_MS);
    expect(seen).toHaveLength(1);
  });

  it("comes from the held list when the new one is late, and does not change under the thumb", async () => {
    const { seen, now, list } = followed();
    await vi.advanceTimersByTimeAsync(DECIDE_BY_MS);
    expect(now().ahead).toMatchObject({ kind: "quest", quest: { id: "palm" } });
    await list(after("lamp"));
    expect(seen).toHaveLength(2);
    expect(now().ahead).toMatchObject({ kind: "quest", quest: { id: "palm" } });
  });

  it("comes from the held list when the new one cannot be read", async () => {
    const { now, noList } = followed();
    await noList();
    expect(now().ahead).toMatchObject({ kind: "quest", quest: { id: "palm" } });
  });

  it("is nothing when the server says nothing is open, and unknown when no list can tell", async () => {
    const first = followed();
    await first.list(after(null));
    expect(first.now().ahead).toEqual({ kind: "nothing" });
    emptyQuestLists();
    const second = followed();
    await vi.advanceTimersByTimeAsync(DECIDE_BY_MS);
    expect(second.now().ahead).toEqual({ kind: "unknown" });
  });

  it("leads past a quest that waits behind this one while the answer is only in review", async () => {
    const shut = aQuest("palm", { state: "locked", lock: "order_locked" });
    noteQuests(EVENT, { ...aList(aStage("souk", [gate, shut, lamp])), upNextId: "gate" });
    const review = followed({ answer: { ...paid(), waiting: true } });
    await review.noList();
    expect(review.now().ahead).toMatchObject({ kind: "quest", quest: { id: "lamp" } });
  });

  it("passes the big moment, which still plays when it is known too late for the button", async () => {
    const everything = aList(aStage("souk", [aQuest("gate", gateDone)]));
    const quick = followed();
    await quick.list({ ...everything, upNextId: null });
    expect(quick.now()).toMatchObject({ continues: true, award: { last: true } });
    // After the last quest the ranking or the shop is no better place than the trail with all its lanterns lit.
    expect(quick.now().ahead).toEqual({ kind: "nothing" });
    expect(leadsTo(quick.now())).toEqual({ kind: "unknown" });
    noteQuests(EVENT, held);
    const slow = followed();
    await vi.advanceTimersByTimeAsync(DECIDE_BY_MS);
    await slow.list({ ...everything, upNextId: null });
    expect(slow.now()).toMatchObject({ continues: false, award: { last: true } });
  });

  it("passes the end of the event also when the new list is late: the phone's own one tells of it", async () => {
    noteQuests(EVENT, aList(aStage("souk", [gate, palmDone])));
    const { now } = followed();
    await vi.advanceTimersByTimeAsync(DECIDE_BY_MS);
    expect(now()).toMatchObject({ continues: true, award: { last: true } });
    expect(leadsTo(now())).toEqual({ kind: "unknown" });
  });
});

/** What the seal says by this list of the phone's, and what it says once the server's has come. */
async function twice(phone: QuestsView, server: QuestsView) {
  noteQuests(EVENT, phone);
  const { now, list } = followed();
  await vi.advanceTimersByTimeAsync(DECIDE_BY_MS);
  const early = now();
  await list(server);
  return { early, corrected: now() };
}
/** The stage of `gate` beside these others, before it was done and after. */
const souk = (...others: readonly Quest[]) => aStage("souk", [gate, ...others]);
const soukAfter = (...others: readonly Quest[]) =>
  aStage("souk", [aQuest("gate", { points: 60, ...gateDone }), ...others]);
const daily = (startsAgainInHours: number) =>
  ({
    refresh: "daily",
    resetsAt: new Date(Date.now() + startsAgainInHours * 3_600_000).toISOString(),
  }) as const;
const FLAG = { continues: true, award: { stage: { name: { en: "souk" } }, last: false } };
const END = { continues: true, award: { last: true } };
const NOTHING_BIG = { continues: false, award: { stage: null, last: false } };

describe("a new list that comes after its seal and knows more than the phone did", () => {
  it("is not needed to know that what was done yesterday is open again today", async () => {
    const seal = await twice(
      aList({ ...souk(palmDone), ...daily(-1) }),
      aList({ ...soukAfter(palm), ...daily(23) }),
    );
    expect(seal.early).toMatchObject(NOTHING_BIG);
    expect(seal.corrected).toMatchObject(NOTHING_BIG);
    // Before the day is over the same list is right.
    const today = await twice(
      aList({ ...souk(palmDone), ...daily(1) }),
      aList({ ...soukAfter(palmDone), ...daily(1) }),
    );
    expect(today.early).toMatchObject(END);
  });

  it("leaves the flag of the stage that was named, also when a quest was added to it", async () => {
    const oasis = aStage("oasis", [lamp]);
    const seal = await twice(
      aList(souk(palmDone), oasis),
      aList(soukAfter(palmDone, aQuest("new")), oasis),
    );
    expect(seal.early).toMatchObject(FLAG);
    expect(seal.corrected).toMatchObject(FLAG);
  });

  it("takes back the end of the event, which goes on with a quest that was added", async () => {
    const seal = await twice(aList(souk(palmDone)), aList(soukAfter(palmDone, aQuest("new"))));
    expect(seal.early).toMatchObject(END);
    expect(seal.corrected).toMatchObject(NOTHING_BIG);
    expect(leadsTo(seal.corrected)).toEqual({ kind: "unknown" });
  });

  it("raises the flag of the last stage instead when only a live poll is still open", async () => {
    const poll = aQuest("sky", { type: "vote", livePoll: true });
    const seal = await twice(aList(souk(palmDone)), aList(soukAfter(palmDone, poll)));
    expect(seal.early).toMatchObject(END);
    expect(seal.corrected).toMatchObject(FLAG);
  });
});

const bonus = (earned: number) => ({
  bonus: { points: 50, earned, settled: earned > 0, item: null },
});
const stageDone = (earned: number) => ({
  ...aList(aStage("souk", [aQuest("gate", gateDone)], bonus(earned)), aStage("oasis", [palm])),
  upNextId: "palm",
});
/** The stage that `gate` finishes, on a phone whose list said that so much of its bonus had been paid. */
async function stageAfter(before: number) {
  noteQuests(EVENT, aList(aStage("souk", [gate], bonus(before)), aStage("oasis", [palm])));
  const quest = followed();
  await quest.list(stageDone(50));
  return quest.now().award.stage;
}

describe("a finished stage", () => {
  it("pays what the server has paid for it since, and nothing it paid long ago", async () => {
    expect(await stageAfter(0)).toMatchObject({ points: 50 });
    expect(await stageAfter(50)).toMatchObject({ points: 0 });
  });

  it("is known without the new list too, and its bonus as soon as the server names it", async () => {
    noteQuests(EVENT, aList(aStage("souk", [gate], bonus(0)), aStage("oasis", [palm])));
    const quest = followed();
    await vi.advanceTimersByTimeAsync(DECIDE_BY_MS);
    expect(quest.now()).toMatchObject({ continues: true, award: { stage: { points: 0 } } });
    await quest.list(stageDone(50));
    expect(quest.now().award.stage).toMatchObject({ name: { en: "souk" }, points: 50 });
  });

  it("comes with a game nobody won, which has no seal and wins nothing", async () => {
    const heard = vi.fn();
    const stop = onCompletion(heard);
    const lost = followed({ quest: undefined, answer: NOTHING_WON } as never);
    await lost.list(stageDone(0));
    expect(lost.now()).toMatchObject({
      award: { mode: "spent", points: 0, stage: { name: { en: "souk" } } },
      ahead: { quest: { id: "palm" } },
      continues: true,
    });
    expect(balanceOf(EVENT)).toBe(120);
    expect(heard).not.toHaveBeenCalled();
    stop();
  });
});

describe("a payment that only the list told of", () => {
  it("is shown at once with all that this list says, and asks for nothing", () => {
    const request = vi.fn();
    const shown = vi.fn();
    noteQuests(EVENT, { ...aList(aStage("souk", [aQuest("gate", gateDone)])), upNextId: null });
    const answer = { ...paidExtrasOf({}), points: 60 };
    follow({ request }, EVENT, { questId: "gate", quest: gate, answer }, shown);
    expect(shown).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        ahead: { kind: "nothing" },
        continues: true,
        award: expect.objectContaining({ points: 60, last: true }),
      }),
    );
    expect(request).not.toHaveBeenCalled();
  });
});

describe("a scan the phone has no name for", () => {
  const scan = { questId: "new", quest: undefined } as unknown as Partial<Receipt>;

  it("touches neither purse nor place until the list names it, and waits longer for that name", async () => {
    const { seen, now, list } = followed(scan);
    await vi.advanceTimersByTimeAsync(NAME_BY_MS - 1);
    expect(seen).toEqual([]);
    expect([balanceOf(EVENT), rankOf(EVENT)]).toEqual([120, 9]);
    await list(aList(aStage("souk", [aQuest("new", gateDone), palm])));
    expect(now().award.quest).toMatchObject({ id: "new" });
    expect([balanceOf(EVENT), rankOf(EVENT)]).toEqual([180, 6]);
  });

  it("ends in a seal without a name when no list comes, which takes its name later", async () => {
    const { now, list } = followed(scan);
    await vi.advanceTimersByTimeAsync(NAME_BY_MS);
    expect(now()).toMatchObject({ award: { quest: null, points: 60 }, ahead: { kind: "unknown" } });
    await list(aList(aStage("souk", [aQuest("new", gateDone), palm])));
    expect(now()).toMatchObject({ award: { quest: { id: "new" } }, ahead: { kind: "unknown" } });
  });

  it("was paid in another event when no list has it: nothing of this event moves or is next", async () => {
    const { now, list } = followed(scan);
    await list(after("lamp"));
    expect(now()).toMatchObject({ ahead: { kind: "unknown" }, award: { paidIn: "elsewhere" } });
    expect([balanceOf(EVENT), rankOf(EVENT)]).toEqual([120, 9]);
  });

  it("moves this event's purse at once when the answer says it was this event", async () => {
    const { now } = followed({ ...scan, answer: paid({ eventId: EVENT }) });
    expect([balanceOf(EVENT), rankOf(EVENT)]).toEqual([180, 6]);
    await vi.advanceTimersByTimeAsync(NAME_BY_MS);
    expect(now().ahead).toMatchObject({ kind: "quest", quest: { id: "gate" } });
  });

  it("asks for nothing when the answer says it was another event", () => {
    const request = vi.fn();
    const shown = vi.fn();
    const answer = paid({ eventId: "event-2" });
    follow({ request }, EVENT, { questId: "new", answer }, shown);
    expect(shown).toHaveBeenLastCalledWith(
      expect.objectContaining({
        ahead: { kind: "unknown" },
        award: expect.objectContaining({ paidIn: "elsewhere" }),
      }),
    );
    expect(request).not.toHaveBeenCalled();
    expect([balanceOf(EVENT), rankOf(EVENT)]).toEqual([120, 9]);
  });

  it("does not put an old balance over one that came meanwhile", async () => {
    const { list } = followed(scan);
    noteBalance(EVENT, 500);
    await list(aList(aStage("souk", [aQuest("new", gateDone)])));
    expect(balanceOf(EVENT)).toBe(500);
  });
});
