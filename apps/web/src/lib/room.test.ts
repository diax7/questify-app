import { describe, expect, it } from "vitest";
import type { CategoryView, QuestView } from "#src/lib/quests.ts";
import {
  chipsOf,
  lateSince,
  readQuestList,
  readRoomSwitches,
  roomQuests,
  roomShows,
  roomStage,
  takesAway,
  type RoomRules,
} from "#src/lib/room.ts";

const NOW = Date.parse("2026-12-24T18:00:00Z");
const BEFORE = "2026-12-24T17:00:00Z";
const AFTER = "2026-12-24T19:00:00Z";
const OPEN: RoomRules = { open: true, flashOn: true };

const quest = (over: Partial<QuestView>): QuestView => ({
  id: "q",
  categoryId: "c",
  type: "quiz",
  title: { ar: "سؤال", en: "Quiz" },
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
  ...over,
});

const category = (quests: readonly QuestView[], orderMode: "any" | "in_order" = "any") =>
  ({ id: "c", orderMode, quests }) as unknown as CategoryView;

const one = (over: Partial<QuestView>, rules = OPEN, orderMode: "any" | "in_order" = "any") => {
  const [row] = roomQuests(
    { categories: [category([quest(over)], orderMode)], focusQuestId: null },
    rules,
    NOW,
  );
  if (row === undefined) throw new Error("no row");
  return row;
};

const POLL = {
  type: "vote",
  config: { live: { choices: "one", results: "after_vote", minutes: 5 } },
} as const;

const says = (over: Partial<QuestView>) => chipsOf(one(over)).map(({ says: word }) => word);

describe("the quests of the control room", () => {
  it("keeps the order players see and knows the pinned one", () => {
    const rows = roomQuests(
      {
        categories: [
          category([quest({ id: "a" }), quest({ id: "b" })]),
          category([quest({ id: "c" })]),
        ],
        focusQuestId: "b",
      },
      OPEN,
      NOW,
    );
    expect(rows.map((row) => [row.quest.id, row.pinned])).toEqual([
      ["a", false],
      ["b", true],
      ["c", false],
    ]);
  });

  it("offers the next step of a flash quest: launch it, then end it, then nothing", () => {
    const flash = { flash: true, opensAt: BEFORE, closesAt: AFTER };
    expect(one({ flash: true, visible: false }).first).toBe("launch");
    expect(one(flash).first).toBe("end");
    expect(one({ ...flash, opensAt: AFTER }).first).toBeNull();
    expect(one({ ...flash, closesAt: BEFORE }).first).toBeNull();
  });

  it("offers no flash action while the event's switch for them is off", () => {
    const row = one({ flash: true, visible: false }, { open: true, flashOn: false });
    expect(row.first).toBeNull();
    expect(row.flash).toBe("draft");
  });

  it("offers the next step of a live poll: send it, then close it, then nothing", () => {
    expect(one({ ...POLL, visible: false }).first).toBe("send");
    expect(one({ ...POLL, pollSentAt: BEFORE, closesAt: AFTER }).first).toBe("close");
    expect(one({ ...POLL, pollSentAt: BEFORE, closesAt: BEFORE }).first).toBeNull();
  });

  it("lets only a step of an ordered category be skipped, and any skipped one come back", () => {
    expect(one({}).switches).toEqual(["pause"]);
    expect(one({}, OPEN, "in_order").switches).toEqual(["pause", "skip"]);
    expect(one({ paused: true, skipped: true }).switches).toEqual(["resume", "unskip"]);
    expect(one({ flash: true, visible: false }, OPEN, "in_order").switches).toEqual(["pause"]);
    expect(one({ ...POLL }, OPEN, "in_order").switches).toEqual(["pause"]);
  });

  it("has nothing to press once the event is over", () => {
    const row = one({ flash: true, opensAt: BEFORE, closesAt: AFTER }, { ...OPEN, open: false });
    expect([row.first, row.pins, row.switches]).toEqual([null, false, []]);
  });

  it("calls a quest hidden only when the team hid it, not when it waits for its start", () => {
    expect(one({ visible: false }).hidden).toBe(true);
    expect(one({ visible: false, flash: true }).hidden).toBe(false);
    expect(one({ ...POLL, visible: false }).hidden).toBe(false);
  });

  it("filters by what needs attention, and shows all for a filter it does not know", () => {
    const paused = one({ paused: true });
    expect(roomShows("paused", paused)).toBe(true);
    expect(roomShows("skipped", paused)).toBe(false);
    expect(roomShows("flash", paused)).toBe(false);
    expect(roomShows("poll", one({ ...POLL }))).toBe(true);
    expect(roomShows("poll", one({ ...POLL, pollSentAt: BEFORE, closesAt: BEFORE }))).toBe(false);
    expect(roomShows("flash", one({ flash: true, opensAt: BEFORE, closesAt: AFTER }))).toBe(true);
    expect(roomShows("flash", one({ flash: true, opensAt: BEFORE, closesAt: BEFORE }))).toBe(false);
    expect(roomShows("all", paused)).toBe(true);
    expect(roomShows("somethingElse", paused)).toBe(true);
  });

  it("says a quest's clock first, then what the team did with it, and nothing about a quest as usual", () => {
    expect(says({})).toEqual([]);
    expect(says({ visible: false })).toEqual(["quests.hidden"]);
    expect(says({ flash: true, opensAt: BEFORE, closesAt: AFTER, paused: true })).toEqual([
      "liveOps.flashUntil",
      "control.quests.paused",
    ]);
    expect(says({ ...POLL, skipped: true })).toEqual([
      "liveOps.pollDraft",
      "control.quests.skipped",
    ]);
  });

  it("names the moment a clock turns: the start of a flash quest to come, the end of one that runs", () => {
    const flash = { flash: true, closesAt: "2026-12-24T20:00:00Z" };
    expect(chipsOf(one({ ...flash, opensAt: AFTER }))[0]?.at).toBe(AFTER);
    expect(chipsOf(one({ ...flash, opensAt: BEFORE }))[0]?.at).toBe(flash.closesAt);
    expect(chipsOf(one({ ...POLL, pollSentAt: BEFORE, closesAt: AFTER }))[0]?.at).toBe(AFTER);
  });

  it("marks what takes something away from players", () => {
    expect((["end", "close", "pause", "skip"] as const).every(takesAway)).toBe(true);
    expect((["launch", "send", "resume", "unskip"] as const).some(takesAway)).toBe(false);
  });
});

describe("where the control room stands", () => {
  it("opens with the event, and is only read once it is over", () => {
    expect((["draft", "scheduled"] as const).map(roomStage)).toEqual(["before", "before"]);
    expect(roomStage("live")).toBe("live");
    expect((["ended", "archived"] as const).map(roomStage)).toEqual(["over", "over"]);
    expect(roomStage(undefined)).toBe("live");
  });

  it("says from when its numbers are only after new ones stayed away for a while", () => {
    expect(lateSince({ failed: true, updatedAt: NOW - 5000 }, NOW)).toBeNull();
    expect(lateSince({ failed: true, updatedAt: NOW - 20_000 }, NOW)).toBe(NOW - 20_000);
    expect(lateSince({ failed: false, updatedAt: NOW - 20_000 }, NOW)).toBeNull();
    expect(lateSince({ failed: true, updatedAt: null }, NOW)).toBeNull();
  });
});

describe("the answer with the quests", () => {
  it("is read with its pin, and refused in any other shape", () => {
    expect(readQuestList({ categories: [], focusQuestId: "b" })).toEqual({
      categories: [],
      focusQuestId: "b",
    });
    expect(readQuestList({ categories: [] })?.focusQuestId).toBeNull();
    expect(readQuestList({ quests: [] })).toBeUndefined();
    expect(readQuestList(null)).toBeUndefined();
  });

  it("says which switches are on, and takes a missing one as on", () => {
    expect(readRoomSwitches({ event: { flashQuests: false, boosts: true } })).toEqual({
      flashOn: false,
      boostsOn: true,
    });
    expect(readRoomSwitches({ event: {} })).toEqual({ flashOn: true, boostsOn: true });
    expect(readRoomSwitches({})).toBeUndefined();
  });
});
