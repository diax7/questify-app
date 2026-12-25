import { createElement, useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "#src/testing/screen.ts";
import type { Paid } from "#src/event/award.ts";
import type { QuestPage } from "#src/event/QuestPage.tsx";
import type { Quest, QuestsView } from "#src/event/quests-api.ts";
import type { SealStage } from "#src/seal/SealStage.tsx";
import type { WantedPicture } from "#src/seal/use-award.ts";
import { answered } from "#src/testing/answers.ts";
import { aList, aQuest, aStage } from "#src/testing/quests.ts";
import { runHook } from "#src/testing/run-hook.ts";

type Given<Part extends (props: never) => ReactNode> = Parameters<Part>[0];

/** The server's list, whether a finished round of the game still waits, and what stands on the page now. */
const world = vi.hoisted(() => ({
  list: null as unknown,
  asked: 0,
  waits: undefined as object | undefined,
  page: null as Given<typeof QuestPage> | null,
  seal: null as Given<typeof SealStage> | null,
}));
vi.mock("#src/api/app-session.ts", () => ({
  api: {
    session: {
      request: async () => {
        world.asked += 1;
        return answered(world.list);
      },
    },
  },
}));
vi.mock("#src/event/use-finished-rounds.ts", () => ({ useFinishedRound: () => world.waits }));
vi.mock("#src/event/EventContext.tsx", () => ({ useEvent: () => ({ eventId: "event-1" }) }));
vi.mock("#src/i18n/provider.tsx", () => ({
  useI18n: () => ({ t: (key: string) => key, language: "en" }),
}));
vi.mock("#src/event/ways.ts", () => ({ openWay: vi.fn() }));
// The parts it is made of draw nothing here; the page and the seal note what they were given while they stand there.
vi.mock("#src/components/Sheet.tsx", () => ({
  Sheet: ({ visible, children }: { visible: boolean; children: ReactNode }) =>
    visible ? children : null,
}));
vi.mock("#src/seal/WayOn.tsx", () => ({ WayOn: () => null, toQuest: () => ({ label: "" }) }));
vi.mock("#src/event/QuestPage.tsx", () => ({
  QuestPage: (props: Given<typeof QuestPage>) => {
    useEffect(() => {
      world.page = props;
      return () => {
        world.page = null;
      };
    });
    return null;
  },
}));
vi.mock("#src/seal/SealStage.tsx", () => ({
  SealStage: (props: Given<typeof SealStage>) => {
    useEffect(() => {
      world.seal = props;
      return () => {
        world.seal = null;
      };
    });
    return null;
  },
}));
vi.mock("#src/seal/SealPicture.tsx", () => ({
  SealPicture: ({ type, onReady }: WantedPicture) => {
    useEffect(() => {
      if (type !== undefined) onReady(type);
    }, [type, onReady]);
    return null;
  },
}));

const { QuestSheet } = await import("#src/event/QuestSheet.tsx");
const { NOTHING_WON } = await import("#src/event/award.ts");
const { emptyQuestLists, noteQuests, useQuestList } = await import("#src/event/quest-list.ts");
const { fetchQuests, findQuest, paidExtrasOf } = await import("#src/event/quests-api.ts");
const { api } = await import("#src/api/app-session.ts");

const EVENT = "event-1";
const paid: Paid = { ...paidExtrasOf({ balance: 180 }), points: 60 };
const palm = aQuest("palm");
const lampDone = aQuest("lamp", { state: "done", done: 1 });

/** Lets every answer arrive. */
const rest = () => new Promise<void>((done) => setTimeout(done, 5));

/** The trail with the page of the quest `gate` open on it, on a phone that holds this list. */
async function trailWith(held: QuestsView) {
  noteQuests(EVENT, held);
  world.list = held;
  const hook = await runHook(
    () => {
      const view = useQuestList(EVENT);
      const [id, setId] = useState<string | null>("gate");
      const quest = view === null || id === null ? undefined : findQuest(view.categories, id);
      return {
        quest,
        timeZone: "Asia/Riyadh",
        onClose: () => setId(null),
        onNext: setId,
        onCompleted: () => undefined,
      };
    },
    (props) => createElement(QuestSheet, props),
  );
  /** What the server says from now on, once some screen has read it. */
  const reads = (list: QuestsView) =>
    hook.does(async () => {
      world.list = list;
      await fetchQuests(api.session, EVENT);
      await rest();
    });
  return {
    ...hook,
    reads,
    /** Something was played on the page: this answer comes, and from now on the server's list has it. */
    pays: (answer: Paid, list: QuestsView) =>
      hook.does(async () => {
        world.list = list;
        world.page?.onPaid(answer);
        await rest();
      }),
    /** The way on from the seal. */
    goesOn: (questId: string) =>
      hook.does(async () => {
        world.seal?.out.next(questId);
        await rest();
      }),
  };
}

beforeEach(() => {
  screen.shown();
  Object.assign(world, { asked: 0, waits: undefined, page: null, seal: null });
});
afterEach(emptyQuestLists);

/** A photo quest that can be sent three times. */
const photo = (done: number) =>
  aQuest("gate", { type: "submission", points: 60, repeatCap: 3, done, earned: done * 60 });
const listWith = (done: number): QuestsView => ({
  ...aList(aStage("souk", [photo(done), palm])),
  upNextId: "gate",
});
/** A game in one stage with these quests, beside a stage that is open. */
const gameBeside = (others: readonly Quest[], fields: Partial<Quest>): QuestsView =>
  aList(
    aStage("souk", [aQuest("gate", { type: "game", points: 60, ...fields }), ...others]),
    aStage("oasis", [palm]),
  );
const OPEN: Partial<Quest> = { game: { attemptsLeft: 1, passed: false } };
const PLAYED: Partial<Quest> = { state: "done", done: 1 };
const WON: Partial<Quest> = { ...PLAYED, earned: 60, game: { attemptsLeft: 0, passed: true } };
const LOST: Partial<Quest> = { ...PLAYED, game: { attemptsLeft: 0, passed: false } };
const lamp = aQuest("lamp");

describe("one finished quest has one seal", () => {
  it("also when it can be done again and is up next itself", async () => {
    const trail = await trailWith(listWith(0));
    await trail.pays(paid, listWith(1));
    expect(world.seal?.taken).toMatchObject({
      award: { points: 60 },
      ahead: { quest: { id: "gate" } },
    });
    await trail.goesOn("gate");
    await trail.reads(listWith(1));
    expect(world.seal).toBeNull();
    expect(world.page?.quest).toMatchObject({ id: "gate", done: 1 });
    // The next time it is done by somebody else: that is news.
    await trail.reads(listWith(2));
    expect(world.seal?.taken).toMatchObject({ award: { mode: "won", points: 60 } });
    await trail.leaves();
  });

  it("also when the list knows of a game's win before the round's own answer comes", async () => {
    world.waits = {};
    const trail = await trailWith(gameBeside([lamp], OPEN));
    await trail.reads(gameBeside([lamp], WON));
    expect(world.seal).toBeNull();
    world.waits = undefined;
    await trail.pays(paid, gameBeside([lamp], WON));
    expect(world.seal?.taken?.award).toMatchObject({ mode: "won", points: 60, balance: 180 });
    await trail.does(() => world.seal?.out.back());
    await trail.reads(gameBeside([lamp], WON));
    expect(world.seal).toBeNull();
    await trail.leaves();
  });

  it("which comes by the list when the server has an answer this page never heard of", async () => {
    const trail = await trailWith(listWith(0));
    world.list = listWith(1);
    await trail.does(async () => {
      world.page?.onRefused({ kind: "refused", code: "already_voted", message: null });
      await rest();
    });
    expect(world.seal?.taken?.award).toMatchObject({ mode: "won", points: 60 });
    await trail.leaves();
  });
});

describe("a game nobody won", () => {
  it("has no seal when its player comes back from it, though the server counts it as done", async () => {
    const trail = await trailWith(gameBeside([lamp], OPEN));
    await trail.does(screen.covered);
    await trail.reads(gameBeside([lamp], LOST));
    await trail.does(screen.shown);
    expect(world.seal).toBeNull();
    expect(world.page?.quest).toMatchObject({ state: "done" });
    await trail.leaves();
  });

  it("still raises the flag of the stage it finished", async () => {
    const trail = await trailWith(gameBeside([lampDone], OPEN));
    await trail.does(screen.covered);
    await trail.reads(gameBeside([lampDone], LOST));
    expect(world.seal).toBeNull();
    await trail.does(screen.shown);
    expect(world.seal).toMatchObject({
      taken: { award: { mode: "spent", points: 0, stage: { name: { en: "souk" } } } },
    });
    expect(world.seal?.children).toBeUndefined();
    await trail.leaves();
  });

  it.each(["while its last try is looked up", "before its round ends"])(
    "raises that flag once when the list is read %s",
    async (when) => {
      const trail = await trailWith(gameBeside([lampDone], OPEN));
      const early = when === "before its round ends";
      if (early) {
        world.waits = {};
        await trail.draws();
        await trail.reads(gameBeside([lampDone], LOST));
      }
      // The round's end came, for the game as the page has it now, and somebody asks whether it was the last try.
      const ends = world.page?.onPaid;
      world.waits = undefined;
      await (early ? trail.draws() : trail.reads(gameBeside([lampDone], LOST)));
      await trail.does(rest);
      const told = world.seal?.taken;
      expect(told).toMatchObject({ award: { mode: "spent", stage: { name: { en: "souk" } } } });
      await trail.does(async () => {
        ends?.(NOTHING_WON, { under: "Not counted" });
        await rest();
      });
      expect(world.seal?.taken).toBe(told);
      // Another day it can be lost again.
      await trail.does(() => world.seal?.out.back());
      expect(world.seal).toBeNull();
      await trail.leaves();
    },
  );

  it("says what was reached first when its round ends on this very page", async () => {
    const trail = await trailWith(gameBeside([lampDone], OPEN));
    world.list = gameBeside([lampDone], LOST);
    await trail.does(async () => {
      world.page?.onPaid(NOTHING_WON, { under: "12 of 20" });
      await rest();
    });
    expect(world.seal).toMatchObject({
      children: "12 of 20",
      taken: { award: { mode: "spent", stage: { points: 0 } }, continues: true },
    });
    await trail.leaves();
  });
});
