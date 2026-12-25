import { createTranslator, MESSAGES, type Language } from "@questify/shared";
import { describe, expect, it } from "vitest";
import type { HomeEvent } from "#src/home/home-reads.ts";
import { nowFacts, startFact } from "#src/home/now-facts.ts";
import type { Now } from "#src/home/now.ts";
import type { Translate } from "#src/i18n/words.ts";

const HOUR = 3_600_000;
const NOW = Date.parse("2026-12-24T18:00:00Z");
const at = (hours: number) => new Date(NOW + hours * HOUR).toISOString();
const translate = createTranslator(MESSAGES);
const wordsIn =
  (language: Language): Translate =>
  (key, params) =>
    translate(key, language, params);

const event = (more: Partial<HomeEvent> = {}): HomeEvent => ({
  id: "a",
  joinCode: "A",
  name: { ar: "درب الفوانيس", en: "Lantern Trail" },
  venue: { ar: "البلدة القديمة", en: "Old Town" },
  statusNow: "live",
  status: "active",
  timezone: "Asia/Riyadh",
  startsAt: at(-2),
  endsAt: at(5),
  points: null,
  rehearsal: false,
  banner: null,
  ...more,
});
const factsOf = (state: Now["state"], more: Partial<HomeEvent>, language: Language = "en") =>
  nowFacts({ state, event: event(more) }, NOW, wordsIn(language), language).map(
    ({ label }) => label,
  );

const iconsOf = (state: Now["state"], more: Partial<HomeEvent>) =>
  nowFacts({ state, event: event(more) }, NOW, wordsIn("en"), "en").map(({ about }) => about);

describe("what stands under the name at the gate", () => {
  it("is that a live event is on, and how long still", () => {
    expect(factsOf("live", {})).toEqual(["Live now", "Ends in 5 hours"]);
    expect(factsOf("live", {}, "ar")).toHaveLength(2);
    expect(factsOf("live", { endsAt: at(0.01) })[1]).toBe("Ends in under a minute");
    expect(factsOf("live", { endsAt: null })).toEqual(["Live now"]);
  });

  it("has an hourglass before what runs out and a clock before what begins", () => {
    expect(iconsOf("live", {})).toEqual([undefined, "until"]);
    const soon = { statusNow: "scheduled", startsAt: at(5), endsAt: at(9) };
    expect(iconsOf("soon", soon)).toEqual(["when", "where"]);
  });

  it("is when and where the next one begins", () => {
    const soon = { statusNow: "scheduled", startsAt: at(5), endsAt: at(9) };
    expect(factsOf("soon", soon)).toEqual(["Starts in 5 hours", "Old Town"]);
    const later = factsOf("soon", { ...soon, startsAt: at(80), endsAt: at(90) });
    expect(later[0]).toMatch(/^Starts (?!in)/);
    expect(factsOf("soon", { ...soon, startsAt: null })).toEqual(["Old Town"]);
    expect(factsOf("soon", { ...soon, venue: { ar: null, en: null } })).toHaveLength(1);
  });

  it("is that the organizer has not answered yet, and the time that matters then", () => {
    const waiting = { status: "pending" } as const;
    expect(factsOf("waiting", waiting)).toEqual(["Waiting for approval", "Ends in 5 hours"]);
    const early = { ...waiting, statusNow: "scheduled", startsAt: at(3) };
    expect(factsOf("waiting", early)).toEqual(["Waiting for approval", "Starts in 3 hours"]);
    expect(factsOf("waiting", { ...early, waitlisted: true })[0]).not.toBe("Waiting for approval");
  });

  it("is that it is over, and never more than two facts", () => {
    expect(factsOf("over", { statusNow: "ended", endsAt: at(-3) })).toHaveLength(1);
    expect(factsOf("live", { rehearsal: true })).toHaveLength(2);
    expect(factsOf("live", { rehearsal: true })[1]).toBe("Live now");
  });
});

const start = (hours: number) =>
  startFact({ startsAt: at(hours), timezone: "Asia/Riyadh" }, NOW, wordsIn("en"), "en");

describe("when an event begins", () => {
  it("is a span on the day itself and a date before it", () => {
    expect(start(23)).toMatchObject({ label: "Starts in 23 hours", tone: "hot" });
    expect(start(25)).toMatchObject({ tone: "calm", about: "when" });
    expect(start(0.005)?.label).toBe("Starts in under a minute");
  });
});
