import { draw, stylesIn } from "#src/testing/draw.ts";
import { buttonsOf, wordsOf } from "#src/testing/souk.ts";
import { DEFAULT_TERMS, type Language } from "@questify/shared";
import { createElement as h } from "react";
import { Dimensions } from "react-native";
import { beforeEach, describe, expect, it, vi } from "vitest";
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

/** The width of the phone. */
const phone = (width: number) =>
  Dimensions.set({ window: { width, height: 844, scale: 1, fontScale: 1 } } as never);
beforeEach(() => phone(390));

type Given = {
  balance: number;
  shop?: object;
  /** The player pinned the lantern themselves. */
  pinned?: boolean;
  tickets?: readonly object[];
  /** Those that were torn while the player looked on. */
  torn?: readonly string[];
  /** The room between the sides of the page. */
  room?: number;
  [of: string]: unknown;
};

/** The head of the lane of a player who saves for a lantern of 200 points. */
function drawn(
  language: Language,
  { balance, shop, pinned = true, tickets = [], torn = [], room = 354, ...prize }: Given,
) {
  const view = readShop({
    shop: { state: "open", desk: { state: "open" }, ...shop },
    balance,
    goalRewardId: pinned ? "lantern" : null,
    redemptions: tickets,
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
      plan: laneOf(view, { now: NOW, ended: false, torn }),
      width: room,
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

  it("leaves the way to the history to the title row, which has it in every state of the shop", () => {
    expect(buttonsOf(drawn("en", { balance: 50, shop: { state: "closed" } }))).toEqual([]);
  });
});

describe("the card of the goal carries its own title, so the prizes come sooner", () => {
  it.each([
    [390, true, "Your goal", "flag"],
    [390, false, "Next reward", "flag-outline"],
    [320, true, "Your goal", "flag"],
  ] as const)("with the flag of the prize's sheet (%s)", (width, pinned, title, flag) => {
    phone(width);
    const html = drawn("en", { balance: 50, pinned });
    expect(buttonsOf(html)).toHaveLength(1);
    expect(buttonsOf(html)[0]![0]).toMatch(new RegExp(`^${title} Desk lantern 200 points 5 left`));
    expect(html).toContain(`data-icon="${flag}"`);
    expect(html).not.toContain('role="heading"');
  });

  it("which is a heading again when the card itself is no button", () => {
    const html = drawn("en", { balance: 300 });
    expect(html).toMatch(/role="heading"[^>]*>Your goal/u);
    expect(buttonsOf(html)).toEqual([["Reserve for 200", true]]);
  });
});

const MUG = {
  id: "a",
  rewardId: "mug",
  kind: "item",
  name: { en: "Fair mug", ar: "كوب المعرض" },
  status: "reserved",
  reservedUntil: "2030-01-01T12:00:00Z",
};
const TAKEN = { ...MUG, status: "handed_over", endedAt: "2030-01-01T09:59:00Z" };

/** What the words of a used ticket leave free before its torn edge, and how much of that its seal covers. */
function atTheEdge(html: string) {
  const [, used = ""] = html.split('data-paper="used"');
  const styles = stylesIn(used);
  const seal = styles.find((style) => style["z-index"] === "2");
  const [, size = ""] = /data-art="check" data-size="(\d+)"/u.exec(used) ?? [];
  return {
    free: Number.parseInt(styles[0]?.["padding-right"] ?? "", 10),
    covered: Number(size) + Number.parseInt(seal?.["right"] ?? "", 10),
  };
}

/** How many cards take half of a page with 784 px of room. */
const cells = (html: string) => html.match(/width:384px/gu)?.length ?? 0;
const slides = (html: string) => html.includes("OverflowScrolling");
const capped = (html: string) => html.includes("max-width:240px");

describe("what lies on the sand of a wide page", () => {
  const two = [MUG, { ...MUG, id: "b", rewardId: "pin", name: { en: "Pin", ar: "دبوس" } }];
  it("is the ticket and the goal beside each other, each as wide as on a phone", () => {
    const html = drawn("en", { balance: 50, tickets: [MUG], room: 784 });
    expect(cells(html)).toBe(2);
    expect(wordsOf(html)).toMatch(/Fair mug.*Your goal Desk lantern/u);
    expect(html).toMatch(/flex-wrap:wrap[^>]*><div[^>]*width:384px/u);
    // One alone does not grow with the page, and several have no row that slides.
    expect(cells(drawn("ar", { balance: 50, room: 784 }))).toBe(1);
    const more = drawn("en", { balance: 50, tickets: two, room: 784 });
    expect(cells(more)).toBe(3);
    expect(slides(more)).toBe(false);
  });

  it("is on a phone one under the other, and several tickets slide", () => {
    expect(cells(drawn("en", { balance: 50, tickets: [MUG] }))).toBe(0);
    expect(slides(drawn("en", { balance: 50, tickets: two }))).toBe(true);
  });
});

describe("the button of the goal", () => {
  it("is never wider than a hand needs, except where it lies under the whole card", () => {
    expect(capped(drawn("en", { balance: 300, room: 784 }))).toBe(true);
    phone(320);
    expect(capped(drawn("en", { balance: 300 }))).toBe(false);
  });
});

describe("a ticket on the sand", () => {
  const tickets = [MUG];
  const desk = { state: "open", location: { en: "Desk by the gate", ar: "مكتب عند البوابة" } };

  it("says where it waits, which a small phone leaves to the open ticket", () => {
    expect(head("en", { balance: 50, tickets, shop: { desk } })).toMatch(
      /Fair mug Desk by the gate 2 hours/u,
    );
    phone(320);
    expect(head("en", { balance: 50, tickets, shop: { desk } })).toMatch(/Fair mug 2 hours/u);
    expect(head("ar", { balance: 50, tickets, shop: { desk } })).not.toContain("البوابة");
  });

  it("torn while the player looked on says what became of it", () => {
    const html = drawn("en", { balance: 50, tickets: [TAKEN], torn: ["a"] });
    expect(wordsOf(html)).toMatch(/^Fair mug Picked up Your goal/u);
  });

  it.each([390, 320])("and is sealed beside its words, on a phone of %i", (width) => {
    phone(width);
    const html = drawn("en", { balance: 50, tickets: [TAKEN], torn: ["a"] });
    const { free, covered } = atTheEdge(html);
    expect(free).toBeGreaterThanOrEqual(covered + 4);
  });
});

describe("the card of the goal stands in the place of its shelf", () => {
  it("and says all that the shelf says: the price, how many are left, how far it is and who gives it", () => {
    const en = head("en", { balance: 50 });
    expect(en).toMatch(/Your goal.*Desk lantern.*200.*5 left.*150 more to go.*Date House/u);
    const ar = head("ar", { balance: 50 });
    expect(ar).toMatch(/هدفك.*فانوس مكتب.*200.*المتبقي: 5.*ينقصك 150.*بيت التمر/u);
  });

  it("and says once how much is still to earn, not again with its track", () => {
    expect(drawn("en", { balance: 50 }).match(/150 more to go/gu)).toHaveLength(1);
    expect(drawn("ar", { balance: 50 }).match(/ينقصك 150/gu)).toHaveLength(1);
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
