import { DEFAULT_TERMS, MESSAGES, createTranslator, type MemberMaps } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { IDEA_ART } from "#src/art/meaning.ts";
import { boostOf, chipsOf, pinOf, proofsOf, whyNot, type Speech } from "#src/event/quest-page.ts";
import type { Quest } from "#src/event/quests-api.ts";
import { withWords } from "#src/i18n/words.ts";
import { aQuest } from "#src/testing/quests.ts";

const NOW = Date.parse("2026-12-24T18:00:00Z");
const inHours = (hours: number) => new Date(NOW + hours * 3_600_000).toISOString();
const translate = createTranslator(MESSAGES);

const speaking = (language: "ar" | "en", more: Partial<Speech> = {}): Speech => ({
  t: withWords((key, params) => translate(key, language, params), DEFAULT_TERMS, language),
  language,
  timeZone: "Asia/Riyadh",
  live: { firstBonus: [] },
  now: NOW,
  ...more,
});

const english = speaking("en");
const quest = (fields: Partial<Quest> = {}) => aQuest("quest-1", { type: "scan_qr", ...fields });
const labels = (fields: Partial<Quest>, speech = english) =>
  chipsOf(quest(fields), speech).map(({ label }) => label);

describe("the facts under a quest's name", () => {
  it("are none for a quest with nothing special", () => {
    expect(labels({})).toEqual([]);
  });

  it("begin with how hard it is, until it is done", () => {
    expect(labels({ difficulty: "hard" })).toEqual(["Hard"]);
    expect(labels({ difficulty: "hard", state: "done", done: 1 })).toEqual(["Done"]);
  });

  it("say when it ends only while it can be played, louder for a flash quest", () => {
    const [closing] = chipsOf(quest({ closesAt: inHours(3) }), english);
    expect(closing).toMatchObject({ label: "Ends in 3 hours", tone: "calm" });
    const flash = { closesAt: inHours(1) };
    const [sooner] = chipsOf(quest({ closesAt: inHours(3), flash }), english);
    expect(sooner).toMatchObject({ label: "Ends in 1 hour", tone: "hot" });
    expect(labels({ closesAt: inHours(3), state: "closed" })).toEqual([]);
    expect(labels({ closesAt: inHours(3), state: "done" })).toEqual(["Done"]);
    expect(labels({ closesAt: inHours(3), waiting: 1 })).toEqual([]);
  });

  it("leave the last ten minutes of a live poll to its own clock", () => {
    const running = (closesAt: string) => labels({ type: "vote", livePoll: true, closesAt });
    expect(running(inHours(2))).toEqual(["Ends in 2 hours"]);
    expect(running(inHours(0.9))).toEqual(["Ends in 54 minutes"]);
    expect(running(inHours(0.1))).toEqual([]);
    expect(labels({ type: "vote", closesAt: inHours(0.1) })).toEqual(["Ends in 6 minutes"]);
  });

  it("never count to nothing: what ends within the minute still says one", () => {
    expect(labels({ closesAt: inHours(0.001) })).toEqual(["Ends in 1 minute"]);
    // The list still has it open: nobody has read a new one since.
    expect(labels({ closesAt: inHours(-1) })).toEqual(["Ended"]);
  });

  it("follow what is left of the first bonus live, and keep the player's own", () => {
    const firstBonus = { points: 25, slots: 50, left: 12, mine: null };
    expect(labels({ firstBonus })).toEqual(["First 50: +25 · 12 left"]);
    const live = { firstBonus: [{ questId: "quest-1", left: 0, slots: 50 }] };
    expect(labels({ firstBonus }, speaking("en", { live }))).toEqual(["First 50: All taken"]);
    const mine = { ...firstBonus, mine: { place: 3 } };
    expect(labels({ firstBonus: mine, state: "done" })).toEqual([
      "Done",
      "First 50: You got bonus #3",
    ]);
    expect(labels({ firstBonus, state: "done" })).toEqual(["Done"]);
  });

  it("say how often it has been done, which a meeting does itself", () => {
    expect(labels({ repeatCap: 3, done: 1 })).toEqual(["1 of 3"]);
    expect(labels({ type: "meet", repeatCap: 5, done: 1 })).toEqual([]);
  });
});

describe("double points beside what a quest pays", () => {
  const boost = { multiplier: 2, endsAt: inHours(3) };
  const beside = (fields: Partial<Quest> = {}, speech = english) =>
    boostOf(quest({ boost, ...fields }), speech);

  it("name their own end only where that comes first", () => {
    expect(beside()).toBe("\u2066×2\u2069 · Ends in 3 hours");
    expect(beside({ closesAt: inHours(5) })).toBe("\u2066×2\u2069 · Ends in 3 hours");
    expect(beside({ closesAt: inHours(1) })).toBe("\u2066×2\u2069");
    expect(beside({ closesAt: inHours(5), flash: { closesAt: inHours(1) } })).toBe(
      "\u2066×2\u2069",
    );
  });

  it("keep their sign before the number in Arabic", () => {
    expect(beside({ closesAt: inHours(1) }, speaking("ar"))).toBe("\u2066×2\u2069");
  });

  it("are not promised to a quest that is done, in review or worth nothing", () => {
    expect(beside({ state: "done" })).toBeNull();
    expect(beside({ waiting: 1 })).toBeNull();
    expect(beside({ points: 0 })).toBeNull();
    expect(boostOf(quest(), english)).toBeNull();
  });

  it("go once they are over, also on a page that is left open", () => {
    const fourHoursLater = speaking("en", { now: Date.parse(inHours(4)) });
    expect(beside({}, fourHoursLater)).toBeNull();
  });
});

const why = (fields: Partial<Quest>, on: "ios" | "web" = "ios") =>
  whyNot(quest(fields), english, on);

describe("why a quest cannot be played", () => {
  it("has no reason for one that can be played or is done", () => {
    expect(why({})).toBeNull();
    expect(why({ state: "done", type: "new_kind" })).toBeNull();
  });

  it("names the time it opens, or only that it has not yet", () => {
    expect(why({ state: "not_yet", opensAt: inHours(2) })?.text).toBe(
      "Opens Thu, 24 Dec 2026, 23:00 (Riyadh time)",
    );
    expect(why({ state: "not_yet" })?.text).toBe("This quest hasn't started yet.");
  });

  it("shows a padlock, a shut gate or the time beside the words of its state", () => {
    expect(why({ state: "locked", lock: "order_locked" })?.art).toBe(IDEA_ART.locked);
    expect(why({ state: "closed" })?.art).toBe(IDEA_ART.shut);
    expect(why({ state: "paused" })?.art).toBe(IDEA_ART.time);
  });

  it("asks for a newer app only when nothing of it can be used", () => {
    expect(why({ type: "new_kind" })?.art).toBe(IDEA_ART.device);
    expect(why({ type: "new_kind", verification: ["quest_qr"] })).toBeNull();
  });

  it("sends a player on the web to the phone app for a quest only a tag can finish", () => {
    expect(why({ verification: ["nfc"] }, "web")?.text).toBe("Needs the phone app");
    expect(why({ verification: ["nfc"] })).toBeNull();
    expect(why({ verification: ["nfc", "quest_qr"] }, "web")).toBeNull();
  });
});

const ways = (fields: Partial<Quest>, nfc = true) =>
  proofsOf(quest(fields), nfc).map(({ way }) => way);

describe("the ways to prove a quest", () => {
  it("are none while it is not open", () => {
    expect(ways({ verification: ["quest_qr"], state: "locked" })).toEqual([]);
    expect(ways({ verification: ["quest_qr"], state: "done" })).toEqual([]);
  });

  it("put the tag first where the phone reads one, then the code, then people", () => {
    const verification = ["my_qr", "kiosk", "quest_qr", "nfc"];
    expect(ways({ verification })).toEqual(["tap", "scan", "show", "kiosk"]);
    expect(ways({ verification }, false)).toEqual(["scan", "show", "kiosk"]);
  });

  it("name a code that is only ever on a station's screen", () => {
    expect(proofsOf(quest({ verification: ["screen_qr"] }), false)).toEqual([
      { way: "scan", label: "quests.action.scanScreen" },
    ]);
    expect(proofsOf(quest({ verification: ["screen_qr", "quest_qr"] }), false)).toEqual([
      { way: "scan", label: "questsTab.scan" },
    ]);
  });

  it("leave only the printed code to a kind this version does not know", () => {
    expect(ways({ type: "new_kind", verification: ["my_qr", "quest_qr"] })).toEqual(["scan"]);
    expect(ways({ type: "new_kind", verification: ["my_qr"] })).toEqual([]);
  });
});

const pin = (id: string, questId: string | null) => ({
  id,
  kind: questId === null ? "amenity" : "quest",
  amenity: questId === null ? "food" : null,
  name: null,
  note: null,
  x: 1,
  y: 1,
  quest: questId === null ? null : { id: questId, state: "open", points: 10 },
  crowd: null,
});

describe("pinOf", () => {
  it("finds the map and the pin of a quest, or nothing", () => {
    const data = {
      maps: [
        { id: "map-1", pins: [pin("pin-1", null)] },
        { id: "map-2", pins: [pin("pin-2", "quest-1")] },
      ],
    } as unknown as MemberMaps;
    expect(pinOf(data, "quest-1")).toEqual({ map: "map-2", pin: "pin-2" });
    expect(pinOf(data, "quest-2")).toBeNull();
    expect(pinOf(undefined, "quest-1")).toBeNull();
  });
});

describe("in Arabic", () => {
  it("puts the word first and keeps the numbers western", () => {
    const arabic = speaking("ar");
    const firstBonus = { points: 25, slots: 50, left: 12, mine: null };
    expect(labels({ firstBonus, closesAt: inHours(2) }, arabic)).toEqual([
      "الانتهاء بعد ساعتين",
      "أول 50: \u200e+25 · بقي 12",
    ]);
  });
});
