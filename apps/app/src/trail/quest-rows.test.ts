import { draw } from "#src/testing/draw.ts";
import {
  DEFAULT_TERMS,
  MESSAGES,
  NO_OVERRIDES,
  createTranslator,
  type Language,
} from "@questify/shared";
import { createElement as h } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Category } from "#src/event/quests-api.ts";
import { NO_SPONSORS } from "#src/event/sponsors.ts";
import { withWords } from "#src/i18n/words.ts";
import { namedButtons } from "#src/testing/names.ts";
import { aQuest, aStage } from "#src/testing/quests.ts";
import { PRESENTED } from "#src/testing/road.ts";
import type { Speech } from "#src/trail/stop-state.ts";

vi.mock("expo-router", () => ({ useIsFocused: () => true }));
vi.mock("#src/api/app-session.ts", () => ({ api: { session: {} } }));
vi.mock("#src/event/EventContext.tsx", () => ({
  useEvent: () => ({ eventId: "fair" }),
  useEventIdOrNull: () => "fair",
  useTerms: () => DEFAULT_TERMS,
  useCurrencyIcon: () => "coin",
}));
vi.mock("#src/event/LiveContext.tsx", () => ({ useLive: () => ({ clockOffsetMs: 0 }) }));
vi.mock("#src/platform/haptics.ts", () => ({}));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));

const { QuestRows } = await import("#src/trail/QuestRows.tsx");

const translate = createTranslator(MESSAGES, NO_OVERRIDES);
const speech = (language: Language): Speech => ({
  t: withWords((key, params) => translate(key, language, params), DEFAULT_TERMS, language),
  language,
  timeZone: "Asia/Riyadh",
  terms: DEFAULT_TERMS,
  live: [],
  now: Date.parse("2026-12-24T12:00:00Z"),
});

/** The list view of these stages, as HTML. */
const listOf = (
  categories: readonly Category[],
  language: Language = "en",
  { presented = false, grid = false } = {},
) =>
  draw(
    h(QuestRows, {
      categories,
      speech: speech(language),
      sponsors: presented ? PRESENTED : NO_SPONSORS,
      grid,
      head: null,
      pull: { pulling: false, pull: () => undefined },
      onOpen: () => undefined,
    }),
    { language },
  );

const quests = [aQuest("Well", { placeName: { ar: "الساحة", en: "Yard" }, minutes: 5 })];
const BONUS = { points: 50, earned: 0, settled: false, item: null };

describe("the quests as a list", () => {
  it("says what finishing a stage pays, as its sign on the road does", () => {
    const stages = [aStage("Souk", quests, { bonus: BONUS }), aStage("Gate", [aQuest("Lamp")])];
    const html = listOf(stages);
    expect(html).toContain('aria-label="Completion bonus: +50"');
    expect(html).toContain("\u2066+50\u2069");
    expect(html).toContain("0 of 10 points · 0 of 1 quests");
  });

  it("gives the only stage a head when it has more to say than its name", () => {
    expect(listOf([aStage("Souk", quests)])).not.toContain("Souk");
    expect(listOf([aStage("Souk", quests, { bonus: BONUS })])).toContain("Souk");
    // The sponsor of the stage "a", with its banner.
    const presented = listOf([aStage("a", quests)], "en", { presented: true });
    expect(presented).toContain("Presented by");
    expect(presented).toContain("Lamps");
  });

  it("reads a row out with all that stands in it", () => {
    expect(listOf([aStage("Souk", quests)])).toContain(
      'aria-label="Well, Points: \u2066+10\u2069, Yard, Minutes: 5"',
    );
    expect(listOf([aStage("Souk", quests)], "ar")).toContain("الساحة، الدقائق: 5");
  });

  it.each([
    ["en", false],
    ["ar", false],
    ["en", true],
    ["ar", true],
  ] as const)("is called by the words that can be read on it (%s, as cards: %s)", (on, grid) => {
    const buttons = namedButtons(listOf([aStage("a", quests)], on, { presented: true, grid }));
    const quest = buttons.filter(({ name }) => name.startsWith("Well"));
    expect(quest).toHaveLength(1);
    for (const { name, words } of buttons) expect(name).toContain(words);
    expect(quest[0]?.words).toBe("Well");
  });
});
