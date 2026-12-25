import { describe, expect, it } from "vitest";
import type { Quest } from "#src/event/quests-api.ts";
import { sampleWin } from "#src/preview/sample-win.ts";
import { aList, aQuest, aStage } from "#src/testing/quests.ts";

const EVENT = "event-1";
const PLAYER = { balance: 120, rank: 9 };
const done: Partial<Quest> = { state: "done", done: 1 };
const gate = aQuest("gate", { points: 60 });
const palm = aQuest("palm", { points: 40 });
const lamp = aQuest("lamp", { points: 25 });

describe("the win of the live phone's sample player", () => {
  it("is the quest that is next for them, with its own points, and leads to the one after it", () => {
    const list = aList(aStage("souk", [aQuest("gate", { points: 60, ...done }), palm, lamp]));
    const taken = sampleWin(EVENT, list, PLAYER);
    expect(taken).toMatchObject({
      questId: "palm",
      continues: false,
      ahead: { kind: "quest", quest: { id: "lamp" } },
      award: { quest: { id: "palm" }, mode: "won", points: 40, paidIn: "here", last: false },
    });
  });

  it("goes into their purse and takes them up in the ranking, and never above the first place", () => {
    const list = aList(aStage("souk", [gate]));
    expect(sampleWin(EVENT, list, PLAYER).award).toMatchObject({
      balance: 180,
      rank: 7,
      before: PLAYER,
    });
    expect(sampleWin(EVENT, list, { balance: 0, rank: 2 }).award).toMatchObject({
      balance: 60,
      rank: 1,
    });
  });

  it("opens no purse and no ranking in an event that shows none", () => {
    const { award } = sampleWin(EVENT, aList(aStage("souk", [gate])), {
      balance: null,
      rank: null,
    });
    expect([award.balance, award.rank]).toEqual([null, null]);
  });

  it("prefers a quest that pays, so there is something to celebrate", () => {
    const free = aQuest("free", { points: 0 });
    const list = aList(aStage("souk", [free, gate]));
    expect(sampleWin(EVENT, list, PLAYER)).toMatchObject({
      questId: "gate",
      award: { points: 60 },
      ahead: { kind: "quest", quest: { id: "free" } },
    });
    expect(sampleWin(EVENT, aList(aStage("souk", [free])), PLAYER)).toMatchObject({
      questId: "free",
      award: { mode: "won", points: 50 },
      ahead: { kind: "nothing" },
    });
  });

  it("is the first quest before the event has started, when none is open yet", () => {
    const closed = { state: "closed" } as const;
    const quests = [aQuest("gate", { points: 60, ...closed }), aQuest("palm", closed)];
    const list = { ...aList(aStage("souk", quests)), upNextId: null };
    expect(sampleWin(EVENT, list, PLAYER)).toMatchObject({ questId: "gate", continues: false });
  });

  it("is the event's last quest for a player who has done everything, and its end follows", () => {
    const quests = [
      aQuest("gate", { points: 60, ...done }),
      aQuest("lamp", { points: 25, ...done }),
    ];
    const list = { ...aList(aStage("souk", quests)), upNextId: null };
    expect(sampleWin(EVENT, list, PLAYER)).toMatchObject({
      questId: "lamp",
      continues: true,
      ahead: { kind: "nothing" },
      award: { mode: "won", points: 25, last: true },
    });
  });

  it("still has points in an event without a single quest, or whose quests could not be read", () => {
    for (const view of [aList(), null]) {
      expect(sampleWin(EVENT, view, PLAYER)).toMatchObject({
        questId: "",
        continues: false,
        ahead: { kind: "nothing" },
        award: { quest: null, mode: "won", points: 50, balance: 170, last: false },
      });
    }
  });
});
