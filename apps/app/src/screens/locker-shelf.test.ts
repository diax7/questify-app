import {
  AVATARS,
  EMPTY_EQUIPMENT,
  type AchievementReward,
  type LevelRewards,
  type LockerEntry,
  type ProfileItem,
} from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  drafted,
  isOn,
  isTheirs,
  patchOf,
  shelfOf,
  type Kind,
  type Locker,
} from "#src/screens/locker-shelf.ts";

const item = (id: string, kind: Kind): ProfileItem => ({
  id,
  kind,
  name: { ar: id, en: id },
  visualKey: id,
});
const entry = (id: string, kind: Kind): LockerEntry => ({
  item: item(id, kind),
  earnedAt: "2026-11-27T18:00:00.000Z",
  source: { kind: "level", level: 3 },
  seen: true,
});
const post = (level: number, id: string | null, kind: Kind = "frame", owned = false) => ({
  level,
  xpFrom: level * 100,
  item: id === null ? null : item(id, kind),
  owned,
});
const reward = (id: string, kind: Kind, owned: boolean): AchievementReward => ({
  id: `for-${id}`,
  name: { ar: id, en: id },
  visualKey: id,
  tier: "gold",
  item: item(id, kind),
  owned,
  earned: owned,
});
const rewards = {
  levels: [
    post(1, null),
    post(2, "brass", "frame", true),
    post(4, "chest", "character"),
    post(5, "dune"),
    post(6, "guide", "title"),
    // The server has just given it, and the locker was read a moment later: it stands there once.
    post(8, "star"),
  ],
  achievements: [reward("whale", "frame", false), reward("falcon", "frame", true)],
} as unknown as LevelRewards;
const locker: Locker = {
  entries: [entry("star", "frame"), entry("brass", "frame"), entry("scout", "title")],
  rewards,
};
const keys = (kind: Kind, from: Locker = locker) => shelfOf(kind, from).map(({ key }) => key);

/** What is on, of everything on the shelf of one kind. */
const on = (kind: Kind, now: Parameters<typeof isOn>[2]) =>
  shelfOf(kind, { ...locker, entries: [entry("oryx", "character"), ...locker.entries] })
    .filter((thing) => isOn(kind, thing, now))
    .map(({ key }) => key);

describe("the shelf of the locker", () => {
  it("has what is theirs first and then what waits, the nearest first, each thing once", () => {
    expect(keys("frame")).toEqual(["none", "star", "brass", "dune", "whale"]);
    expect(keys("title")).toEqual(["none", "scout", "guide"]);
    expect(keys("character")).toEqual([...AVATARS, "chest"]);
    const sandCat = { ...locker, entries: [entry("sand-cat", "character"), ...locker.entries] };
    expect(keys("character", sandCat)).toEqual(["sand-cat", ...AVATARS, "chest"]);
  });

  it("is never empty for a new player, and shows what is theirs when the road could not be read", () => {
    const fresh: Locker = { entries: [], rewards };
    expect(keys("frame", fresh)).toEqual(["none", "dune", "star", "whale"]);
    expect(keys("frame", { ...locker, rewards: null })).toEqual(["none", "star", "brass"]);
  });

  it("changes only one place, and nothing for what is not theirs yet", () => {
    const frames = shelfOf("frame", locker);
    expect(frames.map((thing) => patchOf("frame", thing))).toEqual([
      { frameId: null },
      { frameId: "star" },
      { frameId: "brass" },
      {},
      {},
    ]);
    expect(frames.map(isTheirs)).toEqual([true, true, true, false, false]);
    expect(patchOf("character", { key: "owl", what: "starter", avatar: "owl" })).toEqual({
      avatar: "owl",
    });
  });
});

describe("the look on the stage", () => {
  const worn = { ...EMPTY_EQUIPMENT, character: item("oryx", "character"), title: null };

  it("shows an unsaved change over what is worn, and a starter in place of an earned character", () => {
    expect(drafted(worn, {}, locker.entries)).toEqual(worn);
    expect(drafted(worn, { frameId: "star", titleId: "scout" }, locker.entries)).toEqual({
      character: worn.character,
      frame: item("star", "frame"),
      title: item("scout", "title"),
    });
    expect(drafted(worn, { avatar: "owl" }, locker.entries).character).toBeNull();
    expect(drafted(undefined, { frameId: null }, locker.entries)).toEqual(EMPTY_EQUIPMENT);
  });

  it("knows the one thing of each kind that is on", () => {
    const look = { name: "owl", equipment: worn };
    expect(on("character", look)).toEqual(["oryx"]);
    expect(on("character", { name: "owl", equipment: EMPTY_EQUIPMENT })).toEqual(["owl"]);
    expect(on("frame", look)).toEqual(["none"]);
    expect(on("frame", { ...look, equipment: { ...worn, frame: item("star", "frame") } })).toEqual([
      "star",
    ]);
  });
});
