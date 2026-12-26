import { draw } from "#src/testing/draw.ts";
import { buttonsOf } from "#src/testing/souk.ts";
import { DEFAULT_TERMS, type Language } from "@questify/shared";
import { createElement as h } from "react";
import { Dimensions } from "react-native";
import { describe, expect, it, vi } from "vitest";
import type { HeldPrizes } from "#src/event/held-prizes.ts";
import type { Home } from "#src/event/home-api.ts";

vi.mock("expo-router", () => ({ router: {}, useIsFocused: () => true }));
vi.mock("#src/api/app-session.ts", () => ({ api: {}, keyValueStore: {} }));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));
vi.mock("#src/platform/haptics.ts", () => ({}));
vi.mock("#src/event/LiveContext.tsx", () => ({ useLive: () => ({ clockOffsetMs: 0 }) }));
vi.mock("#src/event/EventContext.tsx", () => ({
  useEvent: () => ({ eventId: "fair", featureOn: () => true }),
  useTerms: () => DEFAULT_TERMS,
}));

const { WaitingForYou } = await import("#src/event/WaitingForYou.tsx");

const home = {
  event: { id: "fair", timezone: "Asia/Riyadh" },
  win: null,
  shopWindow: null,
  helpUnread: 0,
} as unknown as Home;
const held: HeldPrizes = {
  desk: {
    location: null,
    hours: null,
    state: "open",
    confirm: "collect_first",
    timeZone: "Asia/Riyadh",
    sells: false,
  },
  prizes: [
    {
      id: "pin",
      name: { en: "Brass pin", ar: "دبوس نحاسي" },
      reservedUntil: new Date(Date.now() + 26 * 3_600_000).toISOString(),
      collectUntil: null,
      source: "shop",
    },
  ],
};

/** What waits for the player, on a phone of this width. */
function drawn(width: number, language: Language): string {
  Dimensions.set({ window: { width, height: 844, scale: 1, fontScale: 1 } } as never);
  return draw(
    h(WaitingForYou, { home, held, maps: null, ended: false, refresh: () => undefined }),
    { language },
  );
}
/** The button takes a line of its own under the words, and not their room. */
const under = (html: string) =>
  /<div[^>]*width:100%[^>]*><(?:button|div)[^>]*role="button"/u.test(html);

describe("a prize that waits at the desk, on Home", () => {
  it("has the button of its ticket, named with the prize", () => {
    expect(buttonsOf(drawn(390, "en"))).toEqual([["Show my QR · Brass pin", true]]);
    expect(buttonsOf(drawn(390, "ar"))).toEqual([["اعرض رمزي · دبوس نحاسي", true]]);
  });

  it("says its name and until when on whole lines: beside them the button only has room on a large phone", () => {
    expect([320, 390, 402, 430].map((width) => under(drawn(width, "en")))).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });
});
