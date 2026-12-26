import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, holdClock } from "#src/testing/screen.ts";
import { answered } from "#src/testing/answers.ts";
import { aHome } from "#src/testing/home.ts";
import { aList, aQuest, aStage } from "#src/testing/quests.ts";
import { runHook } from "#src/testing/run-hook.ts";

const server = vi.hoisted(() => ({ asked: 0, list: {} as unknown, balance: 0 }));
vi.mock("#src/api/app-session.ts", () => ({
  api: {
    session: {
      request: async ({ path }: Readonly<{ path: string }>) => {
        if (path.endsWith("/home")) {
          await new Promise((there) => setTimeout(there, 80));
          return answered(aHome(server.balance));
        }
        server.asked += 1;
        return answered(server.list);
      },
    },
  },
}));

vi.mock("#src/event/LiveContext.tsx", () => ({ useLive: () => ({ firstBonus: [] }) }));

const { ASK_EVERY_MS, useQuestWatch } = await import("#src/seal/use-quest-watch.ts");
const { balanceOf, emptyPurses, noteBalance } = await import("#src/event/purse.ts");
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
  emptyPurses();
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

  it("fills the purse with what the server says is in it now, which the list does not name", async () => {
    noteBalance(EVENT, 120);
    Object.assign(server, { list: done, balance: 147 });
    const hook = await watch();
    await hook.does(() => hook.now().picture.onReady("challenge"));
    await hook.does(passes(ASK_EVERY_MS));
    // The seal does not wait for it: the coins fly from the old number to the new one.
    expect(hook.now().taken?.award).toMatchObject({ points: 40, before: { balance: 120 } });
    await hook.does(passes(100));
    expect(balanceOf(EVENT)).toBe(147);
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
