import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, holdClock } from "#src/testing/screen.ts";
import { answered } from "#src/testing/answers.ts";
import { aList, aQuest, aStage } from "#src/testing/quests.ts";
import { runHook } from "#src/testing/run-hook.ts";

const server = vi.hoisted(() => ({ asked: 0, list: {} as unknown }));
vi.mock("#src/api/app-session.ts", () => ({
  api: {
    session: {
      request: async () => {
        server.asked += 1;
        return answered(server.list);
      },
    },
  },
}));

const { ASK_EVERY_MS, useQuestWatch } = await import("#src/seal/use-quest-watch.ts");
const { emptyQuestLists, noteQuests } = await import("#src/event/quest-list.ts");

const EVENT = "event-1";
const palm = aQuest("palm");
const open = aList(aStage("souk", [aQuest("coffee", { type: "challenge", points: 40 }), palm]));
const done = aList(
  aStage("souk", [
    aQuest("coffee", { type: "challenge", points: 40, state: "done", done: 1, earned: 40 }),
    palm,
  ]),
);

const passes = (ms: number) => () => vi.advanceTimersByTimeAsync(ms);
const watch = () => runHook(() => useQuestWatch(EVENT, "coffee"));

beforeEach(() => {
  holdClock();
  screen.shown();
  noteQuests(EVENT, open);
  Object.assign(server, { asked: 0, list: open });
});
afterEach(() => {
  vi.useRealTimers();
  emptyQuestLists();
});

describe("a quest the event's team finishes for the player", () => {
  it("gives its seal within one turn of the list, with what it earned, and asks no more", async () => {
    const hook = await watch();
    await hook.does(passes(ASK_EVERY_MS));
    expect(hook.now()).toMatchObject({ taken: null, type: "challenge" });
    // Its seal is loaded while the player still waits.
    await hook.does(() => hook.now().picture.onReady("challenge"));
    server.list = done;
    await hook.does(passes(ASK_EVERY_MS));
    expect(hook.now().taken).toMatchObject({
      questId: "coffee",
      award: { mode: "won", points: 40, quest: { type: "challenge" } },
    });
    // The list that told of it says what is next as well.
    expect(hook.now().taken?.ahead).toMatchObject({ kind: "quest", quest: { id: "palm" } });
    const { asked } = server;
    await hook.does(passes(ASK_EVERY_MS * 3));
    expect(server.asked).toBe(asked);
    await hook.leaves();
  });

  it("asks only while the page is looked at", async () => {
    const hook = await watch();
    await hook.does(screen.covered);
    await hook.does(passes(ASK_EVERY_MS * 3));
    expect(server.asked).toBe(0);
    await hook.does(screen.shown);
    await hook.does(passes(ASK_EVERY_MS));
    expect(server.asked).toBe(1);
    await hook.leaves();
    await passes(ASK_EVERY_MS * 3)();
    expect(server.asked).toBe(1);
  });

  it("says nothing about a quest that was finished before the page opened", async () => {
    noteQuests(EVENT, done);
    server.list = done;
    const hook = await watch();
    await hook.does(passes(ASK_EVERY_MS * 2));
    expect(hook.now().taken).toBeNull();
    await hook.leaves();
  });
});
