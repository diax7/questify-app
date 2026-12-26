import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, holdClock } from "#src/testing/screen.ts";
import type { AuthedResult } from "#src/api/session.ts";
import { answered } from "#src/testing/answers.ts";
import { aList, aQuest, aStage } from "#src/testing/quests.ts";
import { runHook, type Running } from "#src/testing/run-hook.ts";

/** What each question gets, in its order, and after how long; the last one goes on. */
type Answer = Readonly<{ after?: number; gives: () => AuthedResult }>;
const server = vi.hoisted(() => ({ asked: 0, answers: [] as unknown[] }));
vi.mock("#src/api/app-session.ts", () => ({
  api: {
    session: {
      request: () => {
        const answer = (server.answers[server.asked] ?? server.answers.at(-1)) as Answer;
        server.asked += 1;
        return new Promise((resolve) =>
          setTimeout(() => resolve(answer.gives()), answer.after ?? 0),
        );
      },
    },
  },
  keyValueStore: {},
}));
vi.mock("#src/event/EventContext.tsx", () => ({ useEvent: () => ({ paidCount: 0 }) }));
vi.mock("#src/event/launch.ts", () => ({ forget: vi.fn() }));
vi.mock("#src/event/LiveContext.tsx", () => ({ useLive: () => ({ clockOffsetMs: 0 }) }));

const { api } = await import("#src/api/app-session.ts");
const { sheetOpened } = await import("#src/components/sheet-count.ts");
const { nextStop } = await import("#src/event/next-stop.ts");
const { emptyQuestLists } = await import("#src/event/quest-list.ts");
const { paidExtrasOf } = await import("#src/event/quests-api.ts");
const { follow } = await import("#src/seal/follow.ts");
const { lastOf, litOf, newlyLit } = await import("#src/trail/trail-memory.ts");
const { useQuests } = await import("#src/trail/use-quests.ts");

const EVENT = "event-1";
const vote = aQuest("vote", { type: "vote", points: 15 });
const palm = aQuest("palm");
const before = { ...aList(aStage("souk", [vote, palm])), upNextId: "vote" };
/** The same as the server has it afterwards, with a place it has given `palm` meanwhile. */
const voted = { ...vote, state: "done", done: 1, earned: 30 };
const newer = {
  ...aList(aStage("souk", [voted, { ...palm, placeName: { ar: null, en: "Gate 2" } }])),
  upNextId: "palm",
};

const gives = (list: unknown, after = 0): Answer => ({ after, gives: () => answered(list) });
const isLost = (after = 0): Answer => ({ after, gives: () => ({ kind: "network" }) });
const passes = (ms: number) => () => vi.advanceTimersByTimeAsync(ms);
type Trail = Running<ReturnType<typeof useQuests>>;

/** The trail as the player left it for the quest, which has just been answered: the server paid thirty points. */
async function voteOver(answers: readonly Answer[]): Promise<Trail> {
  server.answers = [...answers];
  const trail = await runHook(() => useQuests(EVENT));
  await trail.does(passes(1));
  const answer = { ...paidExtrasOf({ balance: 180, rank: 6 }), points: 30 };
  await trail.does(() =>
    follow(api.session, EVENT, { questId: "vote", quest: vote, answer }, () => undefined),
  );
  return trail;
}

/** What the trail draws from its list: the lantern that catches light, how many burn, what the quest gave, and what is next. */
function roadOf(trail: Trail) {
  const { view } = trail.now();
  const stages = view?.categories ?? [];
  const quests = stages.flatMap((stage) => stage.quests);
  return {
    lights: lastOf(newlyLit(stages, null, []), "vote"),
    lit: litOf(stages, null).length,
    gave: quests[0]?.earned,
    next: view === null ? null : nextStop(view)?.id,
    place: quests[1]?.placeName?.en ?? null,
  };
}
const LIT = { lights: "vote", lit: 1, gave: 30, next: "palm", place: null };
const CONFIRMED = { ...LIT, place: "Gate 2" };

beforeEach(() => {
  holdClock();
  screen.shown();
  server.asked = 0;
});
afterEach(() => {
  vi.useRealTimers();
  emptyQuestLists();
});

describe("the trail after a quest that was paid", () => {
  it("lights its lantern from the server's own answer while the new list is five seconds late", async () => {
    const trail = await voteOver([gives(before), gives(newer, 5_000)]);
    expect(roadOf(trail)).toEqual(LIT);
    await trail.does(passes(4_990));
    expect(roadOf(trail)).toEqual(LIT);
    await trail.does(passes(10));
    expect(roadOf(trail)).toEqual(CONFIRMED);
    await trail.leaves();
  });

  it("keeps it burning when the new list is lost, and asks for it again", async () => {
    const trail = await voteOver([gives(before), isLost(), gives(newer)]);
    await trail.does(passes(3_900));
    expect([roadOf(trail), server.asked]).toEqual([LIT, 2]);
    await trail.does(passes(200));
    expect([roadOf(trail), server.asked]).toEqual([CONFIRMED, 3]);
    await trail.does(passes(60_000));
    expect(server.asked).toBe(3);
    await trail.leaves();
  });

  it("is not put out by a list that was asked for before the payment and comes after it", async () => {
    const trail = await voteOver([gives(before, 2_000), isLost(), gives(newer)]);
    // Nothing was held yet, so the first list the trail shows is one that knows of the payment.
    expect(trail.now().view).toBeNull();
    await trail.does(passes(3_000));
    expect(trail.now().view).toBeNull();
    await trail.does(passes(1_100));
    expect(roadOf(trail)).toEqual(CONFIRMED);
    await trail.leaves();
  });
});

/** How the only quest of a trail stands. */
const stateOf = (trail: Trail) => trail.now().view?.categories[0]?.quests[0]?.state;

describe("the trail when the clock changes a quest", () => {
  const MINUTE = 60_000;
  /** A quest that opens in one minute, and the same once it is open. */
  const soon = () => {
    const opensAt = new Date(Date.now() + MINUTE).toISOString();
    const one = (state: string) => aList(aStage("souk", [aQuest("dates", { state, opensAt })]));
    return { shut: one("not_yet"), open: one("open") };
  };

  it("asks again as it opens, and once more later while the server has not come to it", async () => {
    const { shut, open } = soon();
    server.answers = [gives(shut), gives(shut), isLost(), gives(open)];
    const trail = await runHook(() => useQuests(EVENT));
    await trail.does(passes(MINUTE - 10));
    expect([server.asked, stateOf(trail)]).toEqual([1, "not_yet"]);
    await trail.does(passes(5_000));
    expect([server.asked, stateOf(trail)]).toEqual([2, "not_yet"]);
    await trail.does(passes(30_000));
    expect([server.asked, stateOf(trail)]).toEqual([3, "not_yet"]);
    await trail.does(passes(30_000));
    expect([server.asked, stateOf(trail)]).toEqual([4, "open"]);
    await trail.does(passes(10 * MINUTE));
    expect(server.asked).toBe(4);
    await trail.leaves();
  });

  it("takes nothing from under a page that is open over it, and asks as soon as that is gone", async () => {
    const { shut, open } = soon();
    server.answers = [gives(shut), gives(open)];
    const trail = await runHook(() => useQuests(EVENT));
    await trail.does(passes(1));
    const page = sheetOpened();
    await trail.does(passes(5 * MINUTE));
    expect(server.asked).toBe(1);
    await trail.does(page);
    await trail.does(passes(1));
    expect([server.asked, stateOf(trail)]).toEqual([2, "open"]);
    await trail.leaves();
  });

  it("does not ask while another screen is in front", async () => {
    server.answers = [gives(soon().shut)];
    const trail = await runHook(() => useQuests(EVENT));
    await trail.does(passes(1));
    await trail.does(screen.covered);
    await trail.does(passes(5 * MINUTE));
    expect(server.asked).toBe(1);
    await trail.leaves();
  });
});
