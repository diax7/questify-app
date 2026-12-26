import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { holdClock } from "#src/testing/screen.ts";
import { answered, refused } from "#src/testing/answers.ts";
import { aList, aQuest, aStage } from "#src/testing/quests.ts";
import { runHook } from "#src/testing/run-hook.ts";

const server = vi.hoisted(() => ({ answer: undefined as unknown }));
vi.mock("#src/api/app-session.ts", () => ({
  api: { session: { request: async () => server.answer } },
}));

const live = vi.hoisted(() => ({ firstBonus: [] as unknown[] }));
vi.mock("#src/event/LiveContext.tsx", () => ({ useLive: () => live }));

const { PICTURE_BY_MS, useAward } = await import("#src/seal/use-award.ts");
const { NAME_BY_MS } = await import("#src/seal/follow.ts");
const { A_MOMENT_MS } = await import("#src/seal/use-offers.ts");
const { emptyQuestLists, noteQuests } = await import("#src/event/quest-list.ts");
const { paidExtrasOf } = await import("#src/event/quests-api.ts");

const EVENT = "event-1";
const word = aQuest("word", { type: "enter_code", points: 60 });
const palm = aQuest("palm");
const answer = { ...paidExtrasOf({ balance: 180 }), points: 60 };
const receipt = { questId: "word", quest: word, answer };
/** What a scan brings that no list has named yet. */
const scan = { questId: "word", answer: { ...answer, eventId: EVENT } };

const passes = (ms: number) => () => vi.advanceTimersByTimeAsync(ms);
const holds = (known?: string) => runHook(() => useAward(EVENT, known));

beforeEach(() => {
  holdClock();
  noteQuests(EVENT, aList(aStage("souk", [word, palm])));
  const done = { ...word, state: "done", done: 1 } as const;
  server.answer = answered({ ...aList(aStage("souk", [done, palm])), upNextId: "palm" });
});
afterEach(() => {
  vi.useRealTimers();
  emptyQuestLists();
});

describe("the page of a seal", () => {
  it("comes with its picture, three seconds late, and its way on; until then the screen is at work", async () => {
    const screen = await holds("enter_code");
    expect(screen.now()).toMatchObject({ taken: null, settling: false });
    expect(screen.now().picture.type).toBe("enter_code");
    await screen.does(() => screen.now().take(receipt));
    await screen.does(passes(3000));
    expect(screen.now()).toMatchObject({ taken: null, settling: true });
    await screen.does(() => screen.now().picture.onReady("enter_code"));
    expect(screen.now()).toMatchObject({
      taken: { award: { points: 60 }, ahead: { quest: { id: "palm" } } },
      settling: false,
    });
    await screen.leaves();
  });

  it("does not wait for a picture that was there before the answer", async () => {
    const screen = await holds("enter_code");
    await screen.does(() => screen.now().picture.onReady("enter_code"));
    await screen.does(() => screen.now().take(receipt));
    expect(screen.now()).toMatchObject({ taken: { questId: "word" }, settling: false });
    await screen.leaves();
  });

  it("comes without a picture that cannot be had", async () => {
    const screen = await holds("enter_code");
    await screen.does(() => screen.now().take(receipt));
    await screen.does(passes(PICTURE_BY_MS - 1));
    expect(screen.now().taken).toBeNull();
    await screen.does(passes(1));
    expect(screen.now()).toMatchObject({ taken: { questId: "word" }, settling: false });
    await screen.leaves();
  });

  it("asks for the seal of a scan as soon as something names its quest", async () => {
    emptyQuestLists();
    const screen = await holds();
    expect(screen.now().picture.type).toBeUndefined();
    await screen.does(() => screen.now().take(scan));
    expect(screen.now().picture.type).toBe("enter_code");
    await screen.does(() => screen.now().picture.onReady("enter_code"));
    expect(screen.now().taken).toMatchObject({ award: { quest: { id: "word" } } });
    await screen.leaves();
  });

  it("asks for the camera when the quest took a photo and nothing else", async () => {
    const photo = aQuest("photo", { type: "submission", submission: { accepts: ["photo"] } });
    const screen = await holds("photo");
    await screen.does(() => screen.now().take({ questId: "photo", quest: photo, answer }));
    expect(screen.now().picture.type).toBe("photo");
    await screen.does(() => screen.now().picture.onReady("photo"));
    expect(screen.now()).toMatchObject({ taken: { questId: "photo" }, settling: false });
    await screen.leaves();
  });

  it("stays once it is there, also when a late list still names its quest", async () => {
    emptyQuestLists();
    const list = server.answer;
    const waiting: ((late: unknown) => void)[] = [];
    server.answer = new Promise((resolve) => waiting.push(resolve));
    const screen = await holds();
    await screen.does(() => screen.now().take(scan));
    await screen.does(passes(NAME_BY_MS));
    await screen.does(() => screen.now().picture.onReady(""));
    expect(screen.now().taken).toMatchObject({ award: { quest: null } });
    await screen.does(() => waiting.pop()?.(list));
    expect(screen.now().picture.type).toBe("enter_code");
    expect(screen.now()).toMatchObject({
      taken: { award: { quest: { id: "word" } } },
      settling: false,
    });
    await screen.leaves();
  });

  it("knows whether the bonus for the first was still there when the player answered", async () => {
    const firstBonus = { points: 5, slots: 1, left: 1, mine: null };
    const late = { ...answer, firstBonus: { points: 5, slots: 1, place: null } };
    noteQuests(EVENT, aList(aStage("souk", [{ ...word, firstBonus }, palm])));
    const seen: unknown[] = [];
    for (const left of [1, 0]) {
      live.firstBonus = [{ questId: "word", left, slots: 1 }];
      const screen = await holds("enter_code");
      await screen.does(() => screen.now().picture.onReady("enter_code"));
      await screen.does(() => screen.now().take({ ...receipt, answer: late }));
      seen.push(screen.now().taken?.award.firstGone);
      await screen.leaves();
      noteQuests(EVENT, aList(aStage("souk", [{ ...word, firstBonus }, palm])));
    }
    live.firstBonus = [];
    expect(seen).toEqual([true, false]);
  });

  it("knows a bonus that went while the player was still at the quest, and forgets it after a minute", async () => {
    const firstBonus = { points: 5, slots: 1, left: 1, mine: null };
    const late = { ...answer, firstBonus: { points: 5, slots: 1, place: null } };
    const seen: unknown[] = [];
    for (const wait of [5000, A_MOMENT_MS]) {
      noteQuests(EVENT, aList(aStage("souk", [{ ...word, firstBonus }, palm])));
      live.firstBonus = [{ questId: "word", left: 1, slots: 1 }];
      const screen = await holds("enter_code");
      await screen.does(() => screen.now().picture.onReady("enter_code"));
      live.firstBonus = [{ questId: "word", left: 0, slots: 1 }];
      await screen.draws();
      await screen.does(passes(wait));
      await screen.does(() => screen.now().take({ ...receipt, answer: late }));
      seen.push(screen.now().taken?.award.firstGone);
      await screen.leaves();
    }
    live.firstBonus = [];
    expect(seen).toEqual([true, false]);
  });

  it("is put away with whatever was still on its way", async () => {
    server.answer = refused(503, "busy");
    const screen = await holds("enter_code");
    await screen.does(() => screen.now().take(receipt));
    await screen.does(() => screen.now().clear());
    await screen.does(passes(PICTURE_BY_MS));
    expect(screen.now()).toMatchObject({ taken: null, settling: false });
    await screen.leaves();
  });
});
