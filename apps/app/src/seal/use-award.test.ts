import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { holdClock } from "#src/testing/screen.ts";
import { answered, refused } from "#src/testing/answers.ts";
import { aList, aQuest, aStage } from "#src/testing/quests.ts";
import { runHook } from "#src/testing/run-hook.ts";

const server = vi.hoisted(() => ({ answer: undefined as unknown }));
vi.mock("#src/api/app-session.ts", () => ({
  api: { session: { request: async () => server.answer } },
}));

const { PICTURE_BY_MS, useAward } = await import("#src/seal/use-award.ts");
const { NAME_BY_MS } = await import("#src/seal/follow.ts");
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
