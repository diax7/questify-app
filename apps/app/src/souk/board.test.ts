import { draw } from "#src/testing/draw.ts";
import { buttonsOf, wordsOf } from "#src/testing/souk.ts";
import { DEFAULT_TERMS } from "@questify/shared";
import { createElement as h } from "react";
import { expect, it, vi } from "vitest";
import { readShop } from "#src/event/shop-api.ts";
import { prizeOf } from "#src/souk/shelves.ts";

vi.mock("expo-router", () => ({ useFocusEffect: () => undefined, useIsFocused: () => true }));
vi.mock("#src/api/app-session.ts", () => ({ api: {} }));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));
vi.mock("#src/event/EventContext.tsx", () => ({
  useEvent: () => ({ eventId: "fair" }),
  useEventIdOrNull: () => "fair",
  useTerms: () => DEFAULT_TERMS,
  useCurrencyIcon: () => DEFAULT_TERMS.currency.icon,
}));

const { Board } = await import("#src/souk/Board.tsx");

const NOW = Date.parse("2030-01-01T10:00:00Z");
const PRIZE = {
  id: "lantern",
  kind: "item",
  name: { en: "Desk lantern", ar: "فانوس مكتب" },
  image: "photo",
  price: 200,
  stockLeft: 5,
  tags: { popular: true },
};

it.each([
  [
    "en",
    "Popular Desk lantern 200 points 5 left 150 more to go",
    "Popular Desk lantern 200 5 left 150 more to go",
  ],
  [
    "ar",
    "الأكثر طلبًا فانوس مكتب نقاط: 200 المتبقي: 5 ينقصك 150",
    "الأكثر طلبًا فانوس مكتب 200 المتبقي: 5 ينقصك 150",
  ],
] as const)(
  "a prize on its board is called what can be read on it, once, down to what is still to earn (%s)",
  (language, name, written) => {
    const view = readShop({
      shop: { state: "open", desk: { state: "open" } },
      balance: 50,
      rewards: [PRIZE],
    })!;
    const html = draw(
      h(Board, {
        prizes: [prizeOf(view.rewards[0]!, view, NOW)],
        turn: 0,
        room: 350,
        width: 390,
        now: NOW,
        zone: "Asia/Riyadh",
        sponsorOf: () => undefined,
        onOpen: () => undefined,
      }),
      { language },
    );
    expect(buttonsOf(html)).toEqual([[name, true]]);
    expect(wordsOf(html)).toBe(written);
  },
);
