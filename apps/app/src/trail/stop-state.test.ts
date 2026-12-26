import { DEFAULT_TERMS, MESSAGES, NO_OVERRIDES, createTranslator } from "@questify/shared";
import { describe, expect, it } from "vitest";
import type { Quest } from "#src/event/quests-api.ts";
import { withWords } from "#src/i18n/words.ts";
import { aQuest } from "#src/testing/quests.ts";
import { stopOf, type Speech } from "#src/trail/stop-state.ts";

const translate = createTranslator(MESSAGES, NO_OVERRIDES);
const NOW = Date.parse("2026-12-24T12:00:00Z");
const speech = (language: "ar" | "en", more: Partial<Speech> = {}): Speech => ({
  t: withWords((key, params) => translate(key, language, params), DEFAULT_TERMS, language),
  language,
  timeZone: "Asia/Riyadh",
  terms: DEFAULT_TERMS,
  live: [],
  now: NOW,
  ...more,
});

const later = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();
const seen = (fields: Partial<Quest>, language: "ar" | "en" = "en", more?: Partial<Speech>) =>
  stopOf(aQuest("Falcon", { points: 60, ...fields }), speech(language, more));
const marked = (fields: Partial<Quest>, language: "ar" | "en" = "en", more?: Partial<Speech>) =>
  seen(fields, language, more).mark?.label;

describe("how a stop stands", () => {
  it("burns once it is done and says what it gave", () => {
    const stop = seen({ state: "done", done: 1, earned: 50 });
    expect(stop).toMatchObject({ look: "done", lit: true, points: "\u2066+50\u2069", mark: null });
    expect(stop.said).toBe("Falcon, Done, Points: \u2066+50\u2069");
  });

  it("burns from the first time on, and goes on saying what can still be done and what it gives", () => {
    const again = { repeatCap: 3, done: 1, earned: 60 };
    const mark = { label: "1 of 3" };
    expect(seen(again)).toMatchObject({
      look: "open",
      lit: true,
      points: "\u2066+60\u2069",
      mark,
    });
    expect(seen({ ...again, state: "closed" })).toMatchObject({ look: "shut", lit: true });
    expect(seen({ repeatCap: 3 })).toMatchObject({ look: "open", lit: false });
    expect(seen({ waiting: 1 }).lit).toBe(false);
  });

  it("is open with what it gives", () => {
    expect(seen({})).toMatchObject({ look: "open", points: "\u2066+60\u2069", mark: null });
    expect(seen({}, "ar").said).toBe("Falcon، نقاط: \u2066+60\u2069");
  });

  it("shows no coin and no number for a quest that is worth nothing", () => {
    expect(seen({ points: 0 }).points).toBeNull();
    expect(seen({ state: "done", earned: 0 }).points).toBeNull();
    expect(seen({ points: 0 }).said).toBe("Falcon");
  });

  it("waits while an answer is with the event's team, also once the quest or the event is over", () => {
    for (const state of ["open", "closed", "paused", "locked", "not_live"]) {
      const stop = seen({ state, waiting: 1 });
      expect(stop).toMatchObject({ look: "waiting", mark: { label: "In review" } });
      expect(stop.said).toBe("Falcon, Points: \u2066+60\u2069, In review");
    }
    expect(seen({ waiting: 1, state: "done" }).look).toBe("done");
  });

  it("says what an answer in review will pay, whatever has begun or ended since it was sent", () => {
    expect(seen({ waiting: 1, waitingPoints: 120 }).points).toBe("\u2066+120\u2069");
    expect(seen({ waitingPoints: 120 }).points).toBe("\u2066+60\u2069");
  });

  it("says when it opens, and never less than a minute", () => {
    const soon = { state: "not_yet", opensAt: later(180) };
    expect(seen(soon)).toMatchObject({ look: "soon", points: null });
    expect(marked(soon)).toBe("Starts in 3 hours");
    expect(marked(soon, "ar")).toBe("البدء بعد 3 ساعات");
    expect(marked({ state: "not_yet", opensAt: later(-1) })).toBe("Starts in 1 minute");
    expect(marked({ state: "not_yet" })).toBeUndefined();
  });

  it("carries a padlock and its word while it is locked, whatever locks it", () => {
    const mark = { label: "Locked", tone: "calm", icon: "lock-closed" };
    for (const lock of [null, "order_locked"] as const)
      expect(seen({ state: "locked", lock })).toMatchObject({ look: "shut", points: null, mark });
    // An event may call its quests by a masculine word (ADR-253).
    expect(marked({ state: "locked", lock: null }, "ar")).toBe("مقفل الآن");
  });

  it("says that it is over or paused, and leaves the rest to the event", () => {
    expect(marked({ state: "closed" })).toBe("Ended");
    expect(marked({ state: "paused" }, "ar")).toBe("إيقاف مؤقت");
    for (const state of ["not_live", "a newer state"])
      expect(seen({ state })).toMatchObject({ look: "shut", points: null, mark: null });
  });

  it("tells a screen reader why it is shut in full, and once", () => {
    expect(seen({ state: "locked", lock: null }).said).toBe("Falcon, Locked for now");
  });

  it("tells a screen reader where it is, how long it takes and who presents it", () => {
    const quest = aQuest("Falcon", { placeName: { ar: "البوابة", en: "Gate" }, minutes: 5 });
    const sponsor = { name: { ar: "فوانيس", en: "Lamps" } };
    expect(stopOf(quest, speech("en"), sponsor).said).toBe(
      "Falcon, Points: \u2066+10\u2069, Gate, Minutes: 5, Presented by Lamps",
    );
    expect(stopOf(quest, speech("ar"), sponsor).said).toMatch(
      /، البوابة، الدقائق: 5، برعاية فوانيس$/u,
    );
  });

  it("opens a quest of a newer type only while its printed code works", () => {
    const newer = { type: "hologram" };
    expect(seen(newer).look).toBe("shut");
    const byCode = seen({ ...newer, verification: ["quest_qr"] });
    expect(byCode).toMatchObject({ look: "open", said: "Falcon, Points: \u2066+60\u2069" });
  });
});

describe("the one fact beside the points", () => {
  const bonus = { points: 100, slots: 20, left: 7, mine: null };
  const boost = { multiplier: 2, endsAt: later(30) };

  it("is what is most urgent: the end, then the places left, then the double points", () => {
    const flash = { closesAt: later(40) };
    expect(marked({ flash, firstBonus: bonus, boost })).toBe("Until 15:40");
    expect(marked({ firstBonus: bonus, boost })).toBe("+100 · 7 left");
    expect(marked({ boost })).toBe("×2");
  });

  it("says until when as Home does, with the day when it is not today, and to a screen reader too", () => {
    const flash = { closesAt: later(125) };
    const ends = { endsAt: flash.closesAt, zone: "Asia/Riyadh" };
    expect(seen({ flash }).mark).toEqual({ label: "Until 17:05", tone: "hot", ends });
    expect(marked({ flash }, "ar")).toBe("حتى 17:05");
    expect(seen({ flash }, "ar").said).toMatch(/، حتى 17:05$/u);
    expect(marked({ flash: { closesAt: later(600) } })).toBe("Until Fri 01:00");
  });

  it("counts the places left as the live answer does, and stops at none or at the player's own", () => {
    const live = [{ questId: "Falcon", left: 2, slots: 20 }];
    expect(marked({ firstBonus: bonus }, "en", { live })).toBe("+100 · 2 left");
    const none = [{ questId: "Falcon", left: 0, slots: 20 }];
    expect(marked({ firstBonus: bonus }, "en", { live: none })).toBeUndefined();
    expect(marked({ firstBonus: { ...bonus, mine: { place: 3 } } })).toBeUndefined();
  });

  it("is how far the player is, once begun", () => {
    expect(marked({ repeatCap: 5, done: 2 })).toBe("2 of 5");
    expect(marked({ repeatCap: 5 })).toBeUndefined();
    expect(marked({ steps: { done: 2, needed: 3 } })).toBe("Stamped 2 of 3");
    expect(marked({ steps: { done: 0, needed: 3 } })).toBeUndefined();
  });

  it("belongs to a stop that can be played: a finished one has none", () => {
    expect(marked({ state: "done", boost, firstBonus: bonus })).toBeUndefined();
  });
});
