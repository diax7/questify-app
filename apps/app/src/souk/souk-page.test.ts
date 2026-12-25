import { draw } from "#src/testing/draw.ts";
import { buttonsOf, wordsOf } from "#src/testing/souk.ts";
import { DEFAULT_TERMS, type Language } from "@questify/shared";
import { createElement as h, type ReactNode } from "react";
import { Dimensions } from "react-native";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readShop } from "#src/event/shop-api.ts";

vi.mock("expo-router", () => ({
  router: {},
  useIsFocused: () => true,
  useFocusEffect: () => undefined,
}));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
vi.mock("#src/api/app-session.ts", () => ({ api: {}, keyValueStore: {} }));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));
vi.mock("#src/platform/haptics.ts", () => ({}));
vi.mock("#src/platform/copy.ts", () => ({}));
vi.mock("#src/event/EventContext.tsx", () => ({
  useEvent: () => ({ eventId: "fair", layout: { looks: { shop: "grid" } } }),
  useTerms: () => DEFAULT_TERMS,
  useCurrencyIcon: () => DEFAULT_TERMS.currency.icon,
}));
vi.mock("#src/event/useSponsors.ts", () => ({ useSponsors: () => ({ of: () => undefined }) }));
// The frame of every tab: here only what the shop puts into its title row.
vi.mock("#src/event/EventScreen.tsx", () => ({
  EventScreen: ({ action }: Readonly<{ action?: ReactNode }>) => h("nav", null, action),
}));
vi.mock("#src/souk/SoukSheet.tsx", () => ({ SoukSheet: () => null }));
vi.mock("#src/trail/TrailPage.tsx", () => ({ Night: () => null }));

const { SoukPage } = await import("#src/souk/SoukPage.tsx");

const page = (width: number, fontScale = 1) =>
  Dimensions.set({ window: { width, height: 844, scale: 1, fontScale } } as never);
beforeEach(() => page(390));

/** The title row of a shop with one shelf of so many prizes. */
function row(count: number, { language = "en" as Language, state = "open" } = {}): string {
  const view = readShop({
    shop: { state, desk: { state: "open" } },
    balance: 100,
    goalRewardId: null,
    redemptions: [],
    rewards: Array.from({ length: count }, (_, at) => ({
      id: `r${at}`,
      name: { en: `Prize ${at}`, ar: `جائزة ${at}` },
      kind: "item",
      section: "merch",
      price: 40,
      stockLeft: 5,
    })),
  })!;
  return draw(
    h(SoukPage, {
      view,
      now: Date.parse("2030-01-01T10:00:00Z"),
      ended: false,
      again: async () => undefined,
      actions: { step: undefined } as never,
    }),
    { language },
  );
}
/** What can be pressed there. */
const tools = (...given: Parameters<typeof row>) => buttonsOf(row(...given)).map(([name]) => name);

describe("the title row of the shop", () => {
  it("leads to the history of the player's points, by its name", () => {
    expect(tools(2)).toEqual(["History"]);
    expect(tools(2, { language: "ar" })).toEqual(["السجل"]);
    expect(tools(0)).toEqual(["History"]);
  });

  it("offers the other look only where prizes can stand beside each other", () => {
    expect(tools(3)).toEqual(["History"]);
    expect(tools(4)).toEqual(["Show list", "History"]);
    // The names need a board of their own when the words are this large.
    page(320, 6);
    expect(tools(4)).toEqual(["History"]);
    page(390);
    expect(tools(4, { state: "closed" })).toEqual(["History"]);
  });

  it("leaves the title its room: beside another tool, or with large words, the history is its sign alone", () => {
    page(320);
    expect(wordsOf(row(2))).toBe("History");
    expect(wordsOf(row(4))).toBe("");
    expect(tools(4)).toEqual(["Show list", "History"]);
    page(320, 1.3);
    expect(wordsOf(row(2))).toBe("");
    page(390, 1.3);
    expect(wordsOf(row(2))).toBe("History");
  });
});
