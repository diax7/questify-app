import { draw, stylesIn } from "#src/testing/draw.ts";
import { buttonsOf, hasArt, papersOf, wordsOf } from "#src/testing/souk.ts";
import { DEFAULT_TERMS, type Language } from "@questify/shared";
import { createElement as h } from "react";
import { describe, expect, it, vi } from "vitest";
import { readShop } from "#src/event/shop-api.ts";

vi.mock("expo-router", () => ({
  router: {},
  useIsFocused: () => true,
  useFocusEffect: () => undefined,
}));
vi.mock("#src/api/app-session.ts", () => ({ api: {}, keyValueStore: {} }));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));
vi.mock("#src/platform/haptics.ts", () => ({}));
vi.mock("#src/event/EventContext.tsx", () => ({
  useEvent: () => ({ eventId: "fair" }),
  useTerms: () => DEFAULT_TERMS,
  useCurrencyIcon: () => DEFAULT_TERMS.currency.icon,
}));

const { Past } = await import("#src/souk/Past.tsx");
const { laneOf } = await import("#src/souk/lane-plan.ts");

const NOW = Date.parse("2030-01-01T10:00:00Z");

const COFFEE = {
  id: "coffee",
  rewardId: "coffee",
  kind: "item",
  name: { en: "Cardamom coffee", ar: "قهوة بالهيل" },
  price: 25,
  status: "handed_over",
  source: "shop",
  endedAt: "2029-12-24T10:28:00Z",
};
const PIN = {
  ...COFFEE,
  id: "pin",
  rewardId: "pin",
  name: { en: "Brass pin", ar: "دبوس نحاسي" },
  endedAt: "2029-12-25T10:28:00Z",
};

/** The end of the lane of a player with these used tickets. */
function drawn(tickets: readonly object[], language: Language = "en"): string {
  const view = readShop({
    shop: { state: "open", desk: { state: "open" } },
    balance: 100,
    goalRewardId: null,
    redemptions: tickets,
    rewards: [],
  })!;
  return draw(
    h(Past, {
      past: laneOf(view, { now: NOW, ended: false, torn: [] }).past,
      view,
      now: NOW,
      width: 354,
      onOpen: () => undefined,
    }),
    { language },
  );
}
const names = (html: string) => buttonsOf(html).map(([name]) => name);
/** The pictures of the prizes on it. */
const shown = (tickets: readonly object[]) =>
  ["reward-pin", "reward-coffee", "reward-gift"].filter((name) => hasArt(drawn(tickets), name));

describe("the used tickets at the end of the lane", () => {
  it("are one torn stub for a single prize: its name, when it was picked up, and the seal", () => {
    const html = drawn([COFFEE]);
    expect(papersOf(html)).toEqual(["used"]);
    expect(names(html)).toEqual(["Cardamom coffee Picked up · 24 Dec · 13:28"]);
    expect(hasArt(html, "check")).toBe(true);
    expect(names(drawn([COFFEE], "ar"))).toEqual(["قهوة بالهيل استلمتها · 24 ديسمبر · 13:28"]);
  });

  it("give the name, or their number, three lines, so large words do not cut it", () => {
    for (const tickets of [[COFFEE], [COFFEE, PIN]]) {
      const [title] = stylesIn(drawn(tickets)).flatMap(
        (style) => style["-webkit-line-clamp"] ?? [],
      );
      expect(title).toBe("3");
    }
  });

  it("have no seal when the prize never came", () => {
    const html = drawn([{ ...COFFEE, status: "cancelled" }]);
    expect(names(html)).toEqual(["Cardamom coffee Reservation canceled · 24 Dec · 13:28"]);
    expect(hasArt(html, "check")).toBe(false);
  });

  it("are the same stub with their number when there are several, and it says that it unfolds", () => {
    const html = drawn([COFFEE, PIN]);
    expect(papersOf(html)).toEqual(["used"]);
    expect(names(html)).toEqual(["Past rewards (2)"]);
    expect(html).toContain('aria-expanded="false"');
    expect(names(drawn([COFFEE, PIN], "ar"))).toEqual(["جوائز سابقة (2)"]);
  });

  it("show on that stub what was picked up last, whenever it was reserved and whatever ended since", () => {
    const mug = {
      ...COFFEE,
      id: "mug",
      name: { en: "Fair mug", ar: "كوب المعرض" },
      status: "cancelled",
      endedAt: "2029-12-26T10:28:00Z",
    };
    expect(shown([COFFEE, PIN])).toEqual(["reward-pin"]);
    expect(shown([PIN, COFFEE])).toEqual(["reward-pin"]);
    expect(shown([mug, COFFEE, PIN])).toEqual(["reward-pin"]);
    // None ever came: then the last that ended.
    expect(shown([{ ...COFFEE, status: "expired" }, mug])).toEqual(["reward-gift"]);
  });

  it("are nothing before the first one", () => {
    expect(wordsOf(drawn([]))).toBe("");
  });
});
