import { describe, expect, it } from "vitest";
import { listAfter, type Finish } from "#src/event/list-after.ts";
import { findQuest, type Quest, type QuestsView } from "#src/event/quests-api.ts";
import { aList, aQuest, aStage } from "#src/testing/quests.ts";

const NOW = Date.parse("2026-12-24T18:00:00Z");
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();

const vote = aQuest("vote", { points: 15 });
const palm = aQuest("palm");
const lamp = aQuest("lamp");
const listOf = (...quests: readonly Quest[]): QuestsView => ({
  ...aList(aStage("souk", quests)),
  upNextId: "vote",
});

type Said = Finish["award"];
const WON: Said = { mode: "won", points: 30, first: null, stage: null };
const NEW: Finish["played"] = { done: 0, waiting: 0 };
/** The list once the vote has been answered; `said` is what differs from thirty points won. */
const after = (view: QuestsView, said: Partial<Said> = {}, played: Finish["played"] = NEW) =>
  listAfter(view, { questId: "vote", award: { ...WON, ...said }, played, now: NOW });
const questIn = (view: QuestsView, id = "vote") => findQuest(view.categories, id);

describe("the held list once a quest is finished", () => {
  it("has it done with what it earned, and names the next one", () => {
    const view = after(listOf(vote, palm, lamp));
    expect(questIn(view)).toMatchObject({ state: "done", done: 1, earned: 30 });
    expect(view.upNextId).toBe("palm");
    expect(questIn(view, "palm")).toBe(palm);
  });

  it("counts the bonus for being among the first to what it earned", () => {
    const first = { slots: 20, points: 100, place: 3 };
    expect(questIn(after(listOf(vote), { first }))?.earned).toBe(130);
  });

  it("names no next quest when nothing else is open", () => {
    expect(after(listOf(vote)).upNextId).toBeNull();
    expect(after(listOf(vote, aQuest("later", { state: "not_yet" }))).upNextId).toBeNull();
  });

  it("keeps one open, and next, that can be done again", () => {
    const view = after(listOf({ ...vote, repeatCap: 3 }, palm));
    expect(questIn(view)).toMatchObject({ state: "open", done: 1, earned: 30 });
    expect(view.upNextId).toBe("vote");
  });

  it("counts the meetings of the day, and goes on after the last of them", () => {
    const meeting = { ...vote, repeatCap: 50, meet: { dailyCap: 2, today: 1 } };
    const view = after(listOf(meeting, palm));
    expect(questIn(view)).toMatchObject({ state: "open", meet: { dailyCap: 2, today: 2 } });
    expect(view.upNextId).toBe("palm");
  });

  it("has an answer the event's team still looks at wait, without points", () => {
    const view = after(listOf(vote, palm), { mode: "waiting", points: 60 });
    expect(questIn(view)).toMatchObject({
      state: "open",
      waiting: 1,
      // As it was sent, with double points in it, whatever the quest is worth now.
      waitingPoints: 60,
      done: 0,
      earned: 0,
    });
    expect(view.upNextId).toBe("palm");
  });

  it("has one done that was on record already, and pays nothing twice", () => {
    const view = after(listOf(vote, palm), { mode: "again", points: 0 });
    expect(questIn(view)).toMatchObject({ state: "done", done: 1, earned: 0 });
  });

  it("tells a game that was won from one whose tries are used up", () => {
    const game = { ...vote, game: { attemptsLeft: 1, passed: false } };
    expect(questIn(after(listOf(game)))).toMatchObject({ done: 1, game: { passed: true } });
    const lost = questIn(after(listOf(game, palm), { mode: "spent", points: 0 }));
    expect(lost).toMatchObject({
      state: "done",
      done: 1,
      earned: 0,
      game: { attemptsLeft: 0, passed: false },
    });
  });

  it("knows the bonus of the stage it finished", () => {
    const stage = { name: { ar: null, en: "Souk" }, points: 50, item: null };
    const [souk] = after(listOf(vote), { stage }).categories;
    expect(souk?.bonus).toMatchObject({ earned: 50, settled: true });
  });
});

describe("a stage that is played in order", () => {
  const locked = { state: "locked", lock: "order_locked" } as const;
  const inOrder = (second: Partial<Quest> = {}) =>
    listOf(vote, aQuest("palm", { ...locked, ...second }), aQuest("lamp", locked));

  it("opens the quest after it, and only that one", () => {
    const view = after(inOrder());
    expect(questIn(view, "palm")).toMatchObject({ state: "open", lock: null });
    expect(questIn(view, "lamp")).toMatchObject(locked);
    expect(view.upNextId).toBe("palm");
  });

  it("leaves that one to its own hours", () => {
    const early = after(inOrder({ opensAt: at(5) }));
    expect(questIn(early, "palm")).toMatchObject({ state: "not_yet", lock: null });
    expect(early.upNextId).toBeNull();
    const late = after(inOrder({ opensAt: at(-60), closesAt: at(-1) }));
    expect(questIn(late, "palm")).toMatchObject({ state: "closed", lock: null });
    expect(questIn(after(inOrder({ opensAt: at(-60), closesAt: at(1) })), "palm")?.state).toBe(
      "open",
    );
  });

  it("opens nothing while the event's team still looks at the answer", () => {
    const view = after(inOrder(), { mode: "waiting" });
    expect(questIn(view, "palm")).toMatchObject(locked);
    expect(view.upNextId).toBeNull();
    const more = after(listOf(vote, aQuest("palm", locked), lamp), { mode: "waiting" });
    expect(more.upNextId).toBe("lamp");
  });
});

describe("a list that needs no change", () => {
  it("has the quest done already, or once more than when it was played", () => {
    const done = listOf({ ...vote, state: "done", done: 1, earned: 30 }, palm);
    expect(after(done)).toBe(done);
    const again = listOf({ ...vote, repeatCap: 3, done: 2, earned: 60 });
    expect(after(again, {}, { done: 1 })).toBe(again);
    const third = questIn(after(again, {}, { done: 2 }));
    expect(third).toMatchObject({ state: "done", done: 3, earned: 90 });
  });

  it("has the answer in review already, so what it will pay is not counted twice", () => {
    const sent = { ...vote, repeatCap: 3, waiting: 1, waitingPoints: 60 };
    const waits = { mode: "waiting", points: 60 } as const;
    const view = listOf(sent, palm);
    expect(after(view, waits, { done: 0, waiting: 0 })).toBe(view);
    const second = questIn(after(view, waits, { done: 0, waiting: 1 }));
    expect(second).toMatchObject({ waiting: 2, waitingPoints: 120 });
  });

  it("does not have the quest at all", () => {
    const other = listOf(palm, lamp);
    expect(after(other)).toBe(other);
  });
});
