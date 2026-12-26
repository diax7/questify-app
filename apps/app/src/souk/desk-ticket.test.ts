import { draw } from "#src/testing/draw.ts";
import { buttonsOf, hasArt, papersOf, wordsOf } from "#src/testing/souk.ts";
import { DEFAULT_TERMS, MESSAGES, type Language, type MessageKey } from "@questify/shared";
import { createElement as h } from "react";
import { describe, expect, it, vi } from "vitest";
import { readShop, type DeskItemNow, type DeskSaleNow } from "#src/event/shop-api.ts";
import type { DeskTicket as Shown } from "#src/souk/desk-tickets.ts";

vi.mock("expo-router", () => ({
  router: {},
  useIsFocused: () => true,
  useFocusEffect: () => undefined,
}));
vi.mock("#src/api/app-session.ts", () => ({ api: {}, keyValueStore: {} }));
vi.mock("#src/platform/sound.ts", () => ({ sounds: { cue: () => undefined } }));
vi.mock("#src/platform/haptics.ts", () => ({}));

const { DeskTicket } = await import("#src/souk/DeskTicket.tsx");

const LANGUAGES = ["en", "ar"] as const;
const NAME = { en: "Lantern pin", ar: "دبوس فانوس" };
const PLACE = { en: "Hall B", ar: "القاعة ب" };
const PASS: DeskItemNow = {
  id: "ticket",
  eventId: "fair",
  kind: "item",
  name: NAME,
  state: "collecting",
  until: null,
};
const SALE: DeskSaleNow = {
  id: "sale",
  eventId: "fair",
  rewardId: "camp",
  kind: "item",
  name: NAME,
  price: 1200,
  until: null,
  balanceAfter: 34,
  desk: PLACE,
  rules: null,
  justBought: false,
  currency: DEFAULT_TERMS.currency,
};
const SHOP = readShop({
  shop: { state: "open", desk: { state: "open", location: PLACE } },
  balance: 1234,
  rewards: [],
  redemptions: [],
})!;

type Given = Readonly<{
  language?: Language;
  state?: Shown["state"];
  pressed?: Parameters<typeof DeskTicket>[0]["pressed"];
  aheadMs?: number;
  shop?: typeof SHOP;
}>;
const ticket = (
  shown: Shown,
  { language = "en", pressed = null, aheadMs = 0, shop = SHOP }: Given,
) =>
  draw(h(DeskTicket, { ticket: shown, shop, aheadMs, pressed, answer: async () => undefined }), {
    language,
  });
/** A prize that is the player's already, ready at the desk or held out to them. */
const pass = (item: Partial<DeskItemNow>, given: Given = {}) =>
  ticket({ from: "pass", item: { ...PASS, ...item }, state: given.state ?? "here" }, given);
/** What the desk sells. */
const sale = (item: Partial<DeskSaleNow>, given: Given = {}) =>
  ticket({ from: "sale", item: { ...SALE, ...item }, state: given.state ?? "here" }, given);

const word = (key: MessageKey, language: Language) => MESSAGES[key][language];
/** What a screen reader says of the part that asks. */
const asked = (html: string) =>
  /<div(?=[^>]*role="alert")[^>]*aria-label="([^"]*)"/u.exec(html)?.[1];

describe.each(LANGUAGES)("a ticket under My QR in %s", (language) => {
  it("lies ready: what, where, and nothing to press, for the desk is at work", () => {
    const html = pass({}, { language });
    const words = wordsOf(html);
    for (const part of [NAME[language], PLACE[language], word("shop.collecting", language)])
      expect(words).toContain(part);
    expect(papersOf(html)).toEqual(["waiting", "waiting"]);
    expect(buttonsOf(html)).toEqual([]);
  });

  it("is held out: the player alone says yes, or not now (ADR-137)", () => {
    const html = pass({ state: "offered" }, { language });
    const asks =
      language === "en" ? "Take Lantern pin from the prize desk?" : "استلام دبوس فانوس من المكتب؟";
    expect(asked(html)).toBe(asks);
    expect(buttonsOf(html)).toEqual([
      [word("myQr.accept", language), true],
      [word("operator.notNow", language), true],
    ]);
  });

  it("is sold there: the price after its word in Arabic, and what is left (ruling R26)", () => {
    const html = sale({}, { language });
    const words = wordsOf(html);
    expect(words).toContain(language === "en" ? "1,200 points" : "نقاط: 1,200");
    expect(words).toContain(
      language === "en" ? "Your balance after paying: 34" : "رصيدك بعد الدفع: 34",
    );
    expect(words).toContain(PLACE[language]);
    expect(buttonsOf(html)).toEqual([
      [word("myQr.pay", language), true],
      [word("operator.notNow", language), true],
    ]);
    for (const only of ["myQr.saleRules", "myQr.justBought"] as const)
      expect(words).not.toContain(word(only, language));
  });

  it("shows the coin of the event that sells it: My QR itself is in no event", () => {
    const currency = { ...DEFAULT_TERMS.currency, icon: "gem" } as const;
    expect(hasArt(sale({ currency }, { language }), "coin-gem")).toBe(true);
  });

  it("warns before the same is paid twice, and shows the rules before a first purchase", () => {
    const rules = { en: "Show your badge.", ar: "أبرز بطاقتك." };
    const words = wordsOf(sale({ justBought: true, rules }, { language }));
    expect(words).toContain(word("myQr.justBought", language));
    expect(words).toContain(word("myQr.saleRules", language));
    expect(words).toContain(rules[language]);
  });

  it("is torn once it was taken, and says what became of it (PE-36)", () => {
    for (const [kind, end] of [
      ["item", "souk.pickedUp"],
      ["experience", "souk.confirmed"],
    ] as const) {
      const html = pass({ kind, state: "offered" }, { language, state: "taken" });
      // What the player keeps turns from the one into the other while the small piece falls.
      expect(papersOf(html)).toEqual(["waiting", "used", "waiting"]);
      expect(wordsOf(html.slice(html.indexOf('data-paper="used"')))).toContain(word(end, language));
    }
  });
});

const shut = (html: string) => buttonsOf(html).map(([, on]) => !on);

describe("the two answers", () => {
  it("rest while one of them is on its way, also those of another ticket", () => {
    const pressed = { id: PASS.id, takes: true };
    expect(shut(pass({ state: "offered" }, { pressed }))).toEqual([true, true]);
    expect(shut(sale({}, { pressed }))).toEqual([true, true]);
  });

  it("rest when the desk no longer lists it and nobody knows yet what became of it", () => {
    expect(shut(pass({ state: "offered" }, { state: "left" }))).toEqual([true, true]);
  });
});

describe("the time an offer has left", () => {
  it("runs by the server's clock on a phone that is an hour behind", () => {
    const until = new Date(Date.now() + 3_600_000 + 90_500).toISOString();
    const [given, words] = [{ aheadMs: 3_600_000 }, /(?<!\d)1:3[01]/u];
    expect(wordsOf(sale({ until }, given))).toMatch(words);
  });

  it("is not a prize's: that says how long it waits itself, once its shop is known", () => {
    const until = new Date(Date.now() + 90_500).toISOString();
    const reservedUntil = new Date(Date.now() + 23.5 * 3_600_000).toISOString();
    const mine = { id: PASS.id, kind: "item", name: NAME, price: 60, status: "reserved" };
    const shop = readShop({
      shop: { state: "open", desk: { state: "open", location: PLACE } },
      balance: 1234,
      rewards: [],
      redemptions: [{ ...mine, reservedUntil, collectUntil: until }],
    })!;
    const words = wordsOf(pass({ until }, { shop }));
    expect(words).toContain("23 hours left");
    expect(words).not.toMatch(/1:3[01]/u);
    expect(wordsOf(pass({ until }))).not.toMatch(/left|1:3[01]/u);
  });
});
