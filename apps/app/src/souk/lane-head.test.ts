import { draw } from "#src/testing/draw.ts";
import { wordsOf } from "#src/testing/souk.ts";
import { DEFAULT_TERMS, type Language } from "@questify/shared";
import { createElement as h } from "react";
import { describe, expect, it, vi } from "vitest";
import { readShop } from "#src/event/shop-api.ts";
import { laneOf } from "#src/souk/lane-plan.ts";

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
  useEventIdOrNull: () => "fair",
  useTerms: () => DEFAULT_TERMS,
  useCurrencyIcon: () => DEFAULT_TERMS.currency.icon,
}));
vi.mock("#src/event/useSponsors.ts", () => ({
  useSponsors: () => ({
    of: (kind: string, id: string) =>
      kind === "reward" && id === "lantern"
        ? { id: "s", name: { en: "Date House", ar: "بيت التمر" }, tier: "gold", logo: null }
        : undefined,
  }),
}));

const { LaneHead } = await import("#src/souk/LaneHead.tsx");

const NOW = Date.parse("2030-01-01T10:00:00Z");
const nothing = () => undefined;

/** The head of the lane of a player who saves for a lantern of 200 points. */
function drawn(
  language: Language,
  { balance, shop, ...prize }: { balance: number; shop?: object; [of: string]: unknown },
) {
  const view = readShop({
    shop: { state: "open", desk: { state: "open" }, ...shop },
    balance,
    goalRewardId: "lantern",
    rewards: [
      {
        id: "lantern",
        kind: "item",
        name: { en: "Desk lantern", ar: "فانوس مكتب" },
        price: 200,
        stockLeft: 5,
        ...prize,
      },
    ],
  })!;
  return draw(
    h(LaneHead, {
      view,
      now: NOW,
      ended: false,
      plan: laneOf(view, { now: NOW, ended: false, torn: [] }),
      width: 354,
      tears: { tearOf: () => "torn" as const },
      again: async () => undefined,
      actions: {
        step: undefined,
        open: nothing,
        close: nothing,
        pending: null,
        problem: null,
        returned: false,
        reserve: async () => undefined,
        cancel: nothing,
        collect: async () => undefined,
        pin: async () => undefined,
      },
    }),
    { language },
  );
}
/** The words on it. */
const head = (...given: Parameters<typeof drawn>) => wordsOf(drawn(...given));

describe("a shop that has closed", () => {
  it("says when it did, and keeps the day and its month on one line", () => {
    const shop = { state: "closed", closesAt: "2029-12-31T14:05:00Z" };
    expect(drawn("en", { balance: 50, shop })).toMatch(/closed on Mon 31\u00a0Dec, 17:05/u);
    expect(drawn("ar", { balance: 50, shop })).toMatch(/31\u00a0ديسمبر/u);
  });
});

describe("the card of the goal stands in the place of its shelf", () => {
  it("and says all that the shelf says: the price, how many are left, how far it is and who gives it", () => {
    const en = head("en", { balance: 50 });
    expect(en).toMatch(/Your goal.*Desk lantern.*200.*5 left.*150 more to go.*Date House/u);
    const ar = head("ar", { balance: 50 });
    expect(ar).toMatch(/هدفك.*فانوس مكتب.*200.*المتبقي: 5.*ينقصك 150.*بيت التمر/u);
  });

  it("with the price once: on its button as soon as it can be paid", () => {
    const ready = head("en", { balance: 300 });
    expect(ready.match(/200/gu)).toHaveLength(1);
    expect(ready).toContain("5 left");
  });

  it("without a button while it cannot be reserved, and with what stands in the way", () => {
    const later = head("en", { balance: 300, shop: { state: "not_open" } });
    expect(later).toMatch(/Opens with the event.*Desk lantern 200 5 left/u);
    const soon = head("en", { balance: 300, opensAt: "2030-01-01T15:00:00Z" });
    expect(soon).toMatch(/200 5 left Available from 18:00/u);
    const shop = { reservation: false };
    const desk = head("en", { balance: 300, shop });
    expect(desk).toMatch(/200 5 left At the desk/u);
    for (const words of [later, soon, desk]) expect(words).not.toContain("Reserve");
    expect(head("ar", { balance: 300, shop })).toMatch(/200 المتبقي: 5 عند مكتب الجوائز/u);
    // What is still to earn is said beside it.
    expect(head("en", { balance: 50, shop })).toMatch(/At the desk.*150 more to go/u);
  });

  it("and nothing but that it is gone when none are left", () => {
    const gone = head("en", { balance: 50, stockLeft: 0 });
    expect(gone).toMatch(/Desk lantern.*Sold out/u);
    expect(gone).not.toContain("0 left");
  });
});
