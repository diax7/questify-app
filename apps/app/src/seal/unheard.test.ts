import { afterEach, describe, expect, it } from "vitest";
import type { Paid } from "#src/event/award.ts";
import { emptyQuestLists, noteQuests } from "#src/event/quest-list.ts";
import type { Category, Quest, QuestsView } from "#src/event/quests-api.ts";
import { unheard, useUnheard } from "#src/seal/unheard.ts";
import { aList, aQuest, aStage } from "#src/testing/quests.ts";
import { runHook } from "#src/testing/run-hook.ts";

const EVENT = "event-1";
const photo = (fields: Partial<Quest> = {}) => aQuest("photo", { points: 35, ...fields });
const OPEN = photo();
const DONE = photo({ done: 1, earned: 35, state: "done" });
const lamp = aQuest("lamp");
const doneLamp = aQuest("lamp", { state: "done", done: 1 });

const souk = (quests: readonly Quest[], earned = 0): Category =>
  aStage("souk", quests, { bonus: { points: 50, earned, settled: earned > 0, item: null } });
/** A list with one stage, beside one that is still open. */
const listOf = (quests: readonly Quest[], earned = 0): QuestsView =>
  aList(souk(quests, earned), aStage("oasis", [aQuest("palm")]));
const between = (before: readonly Quest[], after: readonly Quest[]) =>
  unheard("photo", listOf(before), listOf(after));

const bonusFor = (then: number, now: number) =>
  unheard("photo", listOf([OPEN], then), listOf([DONE], now))?.answer.bonus;

const game = (fields: Partial<Quest>) => photo({ type: "game", ...fields });
const PLAYED = game({ game: { attemptsLeft: 1, passed: false } });
const LOST = game({ state: "done", done: 1, game: { attemptsLeft: 0, passed: false } });

describe("a payment nobody here heard of", () => {
  it("is what the list says was earned since, for the quest as it was", () => {
    expect(between([OPEN], [DONE])).toMatchObject({ quest: { done: 0 }, answer: { points: 35 } });
    const twice = photo({ repeatCap: 3, done: 2, earned: 80 });
    expect(between([DONE], [twice])).toMatchObject({ answer: { points: 45 } });
  });

  it("has the bonus of a stage that was paid with it, and not one from before", () => {
    expect(bonusFor(0, 50)).toEqual({ points: 50, category: { ar: null, en: "souk" }, item: null });
    expect(bonusFor(50, 50)).toBeNull();
  });

  it("is nothing for an answer that only waits, a list that says the same, or another quest", () => {
    expect(between([OPEN], [photo({ waiting: 1 })])).toBeNull();
    expect(between([DONE], [DONE])).toBeNull();
    expect(between([lamp], [doneLamp])).toBeNull();
    expect(between([OPEN], [lamp])).toBeNull();
  });
});

describe("a game whose tries were used up while nobody here heard of it", () => {
  it("is no news, unless it finished its stage or the event", () => {
    expect(between([PLAYED, lamp], [LOST, lamp])).toBeNull();
    expect(between([PLAYED, doneLamp], [LOST, doneLamp])).toMatchObject({
      answer: { spent: true, points: 0 },
    });
    // A flash quest does not count for its stage, but for the event.
    const flash = { closesAt: "2026-12-24T18:00:00.000Z" };
    const quick = [{ ...PLAYED, flash }, doneLamp];
    const over = [{ ...LOST, flash }, doneLamp];
    expect(between(quick, over)).toBeNull();
    expect(unheard("photo", aList(souk(quick)), aList(souk(over)))?.answer.spent).toBe(true);
  });

  it("is a win like any other when it was won", () => {
    const won = game({
      state: "done",
      done: 1,
      earned: 35,
      game: { attemptsLeft: 0, passed: true },
    });
    const news = between([PLAYED, lamp], [won, lamp]);
    expect(news?.answer).toMatchObject({ points: 35 });
    expect(news?.answer.spent).toBeUndefined();
  });
});

/** A page with this quest on it; `told` is every payment it was told of. */
async function page() {
  const told: Paid[] = [];
  const at: { questId: string | undefined; listens: boolean } = {
    questId: "photo",
    listens: true,
  };
  const hook = await runHook(() =>
    useUnheard(EVENT, at.questId, at.listens, (_quest, answer) => {
      told.push(answer);
    }),
  );
  const list = (view: QuestsView) => hook.does(() => noteQuests(EVENT, view));
  return { told, at, hook, list };
}

describe("the page that listens", () => {
  afterEach(emptyQuestLists);

  it("is told once, and not while something else is at it", async () => {
    noteQuests(EVENT, listOf([OPEN]));
    const { told, at, hook, list } = await page();
    // The answer of this very quest is on its way while the list already knows.
    at.listens = false;
    await hook.draws();
    await list(listOf([DONE]));
    expect(told).toEqual([]);
    // It was lost.
    at.listens = true;
    await hook.draws();
    await hook.draws();
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({ points: 35 });
  });

  it("is told nothing of an answer that was taken here", async () => {
    noteQuests(EVENT, listOf([OPEN]));
    const { told, at, hook, list } = await page();
    at.listens = false;
    await hook.draws();
    // Whoever takes an answer puts it into the list as well, and says so.
    await list(listOf([DONE]));
    hook.now()();
    at.listens = true;
    await hook.draws();
    await list(listOf([{ ...DONE }]));
    expect(told).toEqual([]);
  });

  it("compares with the last list when another quest is opened, not with that quest's first look", async () => {
    noteQuests(EVENT, listOf([OPEN, lamp]));
    const { told, at, hook, list } = await page();
    at.questId = undefined;
    await hook.draws();
    await list(listOf([OPEN, doneLamp]));
    at.questId = "lamp";
    await hook.draws();
    expect(told).toEqual([]);
  });
});
