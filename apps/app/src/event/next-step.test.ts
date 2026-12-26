import { draw } from "#src/testing/draw.ts";
import { aHome } from "#src/testing/home.ts";
import { wordsOf } from "#src/testing/souk.ts";
import { DEFAULT_LAYOUT, DEFAULT_TERMS, composedLayoutOf, type Language } from "@questify/shared";
import { createElement as h } from "react";
import { Dimensions } from "react-native";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readHome, type Home, type RankingAnswer } from "#src/event/home-api.ts";

vi.mock("expo-router", () => ({ router: {}, useIsFocused: () => true }));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
vi.mock("#src/api/app-session.ts", () => ({ api: {}, keyValueStore: {} }));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));
vi.mock("#src/platform/haptics.ts", () => ({}));
vi.mock("#src/event/LiveContext.tsx", () => ({ useLive: () => ({ clockOffsetMs: 0 }) }));
vi.mock("#src/event/EventContext.tsx", () => ({
  useEvent: () => ({
    eventId: "event-1",
    featureOn: () => true,
    layout: composedLayoutOf(DEFAULT_LAYOUT),
  }),
  useTerms: () => DEFAULT_TERMS,
  useCurrencyIcon: () => DEFAULT_TERMS.currency.icon,
}));

const { NextStep } = await import("#src/event/NextStep.tsx");

/** The first place of all, as the ranking says it before and after the results. */
const FIRST: RankingAnswer = {
  kind: "ranking",
  ranking: { rows: [], me: { rank: 1 }, total: 9 },
} as unknown as RankingAnswer;

/** The card at the end of an event, for a player with 180 points who stands first. */
function atTheEnd(language: Language, fields: object): string {
  const { event } = aHome(180);
  const over = { ...event, statusNow: "ended", rehearsal: false, locationPrompt: false };
  const home = readHome(aHome(180, { rankingOn: true, ...fields, event: over })) as Home;
  const standing = home.standing as Extract<Home["standing"], { status: "active" }>;
  return draw(h(NextStep, { home, standing, ranking: FIRST, moment: "over" }), { language });
}

beforeEach(() =>
  Dimensions.set({ window: { width: 390, height: 844, scale: 1, fontScale: 1 } } as never),
);

describe("the card of an event that is over", () => {
  it("says the points and that the results come, and no place and no medal until they are out", () => {
    const said = { en: ["Results soon", "Rank 1"], ar: ["النتائج قريبًا", "المركز 1"] } as const;
    for (const language of ["en", "ar"] as const) {
      const html = atTheEnd(language, {});
      const [soon, place] = said[language];
      expect(wordsOf(html)).toContain("180");
      expect(wordsOf(html)).toContain(soon);
      expect(wordsOf(html)).not.toContain(place);
      expect(html).not.toContain("medal");
      const out = atTheEnd(language, { finale: { place: 1 } });
      expect(wordsOf(out)).toContain(place);
      expect(wordsOf(out)).not.toContain(soon);
      expect(out).toContain("medal");
    }
  });

  it("promises no results where there is no ranking", () => {
    const words = wordsOf(atTheEnd("en", { rankingOn: false }));
    expect(words).toContain("Earned in all");
    expect(words).not.toContain("Results soon");
  });
});
