import { describe, expect, it } from "vitest";
import {
  asksToOpen,
  namedQuest,
  NEW_STAGE,
  openOn,
  type QuestAddress,
} from "#src/lib/quest-open.ts";
import type { CategoryView, QuestView } from "#src/lib/quests.ts";
import type { RoomStage } from "#src/lib/room.ts";

const quest = (id: string, type: QuestView["type"], categoryId = "c1"): QuestView => ({
  id,
  categoryId,
  type,
  title: { ar: null, en: id },
  description: { ar: null, en: null },
  points: 10,
  repeatCap: 1,
  opensAt: null,
  closesAt: null,
  visible: true,
  position: 0,
  config: {},
  verification: [],
  itemId: null,
  place: null,
  pollSentAt: null,
});
const stage = (id: string): CategoryView => ({
  id,
  name: { ar: null, en: id },
  position: 0,
  orderMode: "any",
  opensAt: null,
  unlockAfter: null,
  completionBonus: 0,
  refresh: "none",
  hidden: false,
  itemId: null,
  quests: [],
});

const STAGES = [stage("c1"), stage("c2")];
const reading =
  (address: Partial<Record<QuestAddress, string>>) =>
  (name: QuestAddress): string | null =>
    address[name] ?? null;

const newIn = (stageId: string) => ({ kind: "quest", quest: null, like: null, stageId });

type More = Partial<Parameters<typeof openOn>[1]>;
const opened = (address: Partial<Record<QuestAddress, string>>, more: More = {}) =>
  openOn(reading(address), { stages: STAGES, quest: null, stage: null, time: "before", ...more });

describe("what the address of the quests page asks for", () => {
  it("names one quest at most", () => {
    expect(namedQuest(reading({}))).toBeNull();
    expect(namedQuest(reading({ new: "1" }))).toBeNull();
    expect(namedQuest(reading({ edit: "q1" }))).toBe("q1");
    expect(namedQuest(reading({ new: "1", like: "q2" }))).toBe("q2");
    expect(namedQuest(reading({ tags: "q3" }))).toBe("q3");
  });

  it("asks for nothing without one of its own words", () => {
    expect(asksToOpen(reading({}))).toBe(false);
    expect(asksToOpen(reading({ stage: "c1" }))).toBe(true);
  });
});

describe("what opens over the page", () => {
  it("is nothing without an address", () => {
    expect(opened({})).toBeNull();
  });

  it("puts a new quest at the end of the trail, or in the stage it was started from", () => {
    expect(opened({ new: "1" })).toEqual(newIn("c2"));
    expect(opened({ new: "1", in: "c1" })).toEqual(newIn("c1"));
    expect(opened({ new: "1", in: "gone" })).toEqual(newIn("c2"));
    expect(opened({ new: "1" }, { stages: [] })).toBeNull();
  });

  it("starts a copy in the stage of the first one, and nothing when that is gone", () => {
    const like = quest("q1", "quiz");
    expect(opened({ new: "1", like: "q1" }, { quest: like })).toEqual({
      kind: "quest",
      quest: null,
      like,
      stageId: "c1",
    });
    expect(opened({ new: "1", like: "q1" })).toBeNull();
  });

  it("opens a quest and a stage by their ids, and nothing for one that is gone", () => {
    const one = quest("q1", "vote", "c2");
    expect(opened({ edit: "q1" }, { quest: one })).toEqual({
      kind: "quest",
      quest: one,
      like: null,
      stageId: "c2",
    });
    expect(opened({ edit: "q1" })).toBeNull();
    expect(opened({ stage: NEW_STAGE })).toEqual({ kind: "stage", stage: null });
    expect(opened({ stage: "c1" }, { stage: STAGES[0] ?? null })).toEqual({
      kind: "stage",
      stage: STAGES[0],
    });
    expect(opened({ stage: "gone" })).toBeNull();
  });

  it.each([
    ["votes", "vote"],
    ["answers", "survey"],
    ["tags", "scan_qr"],
  ] as const)("shows the %s of a quest that has them only", (name, type) => {
    const has = quest("q1", type);
    const hasNone = quest("q1", "enter_code");
    expect(opened({ [name]: "q1" }, { quest: has })).toEqual({ kind: name, quest: has });
    expect(opened({ [name]: "q1" }, { quest: hasNone })).toBeNull();
    expect(opened({ [name]: "q1" })).toBeNull();
  });

  it("changes nothing once the event is over, and still shows what came of it", () => {
    const over: { time: RoomStage } = { time: "over" };
    const vote = quest("q1", "vote");
    expect(opened({ new: "1" }, over)).toBeNull();
    expect(opened({ edit: "q1" }, { ...over, quest: vote })).toBeNull();
    expect(opened({ stage: NEW_STAGE }, over)).toBeNull();
    expect(opened({ votes: "q1" }, { ...over, quest: vote })).toEqual({
      kind: "votes",
      quest: vote,
    });
  });
});
