import { draw, stylesIn } from "#src/testing/draw.ts";
import { buttonsOf, hasArt, papersOf, wordsOf } from "#src/testing/souk.ts";
import { DEFAULT_TERMS, MESSAGES, type Language, type MessageKey } from "@questify/shared";
import { createElement as h } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { reach } from "#src/api/reach.ts";
import { readShop, type ShopView } from "#src/event/shop-api.ts";
import type { ShopActions, Step } from "#src/event/use-shop.ts";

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
  useEvent: () => ({ eventId: "fair", helpOn: true, featureOn: () => false }),
  useTerms: () => DEFAULT_TERMS,
  useCurrencyIcon: () => DEFAULT_TERMS.currency.icon,
}));
vi.mock("#src/event/useSponsors.ts", () => ({ useSponsors: () => ({ of: () => undefined }) }));

const { SoukSheet } = await import("#src/souk/SoukSheet.tsx");

const NOW = Date.parse("2030-01-01T10:00:00Z");
const LANGUAGES = ["en", "ar"] as const;
const inMinutes = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();

const PRIZE = {
  id: "lantern",
  kind: "item",
  name: { en: "Desk lantern", ar: "فانوس مكتب" },
  description: { en: "Brass, with a candle.", ar: "نحاس، ومعه شمعة." },
  price: 200,
  stockLeft: 5,
};
const TICKET = {
  id: "ticket",
  rewardId: PRIZE.id,
  kind: "item",
  name: PRIZE.name,
  price: 200,
  status: "reserved",
  source: "shop",
  reservedUntil: inMinutes(90),
};
const DESK = {
  location: { en: "Hall B", ar: "القاعة ب" },
  hours: null,
  state: "open",
  confirm: "collect_first",
};
type Given = Readonly<{
  prize?: object;
  ticket?: object;
  shop?: object;
  desk?: object;
  balance?: number;
  goalRewardId?: string;
}>;

/** The shop of a player with 300 points. */
const shopWith = ({ prize, ticket, shop, desk, balance = 300, goalRewardId }: Given): ShopView =>
  readShop({
    shop: { state: "open", pickupMinutes: 120, desk: { ...DESK, ...desk }, ...shop },
    balance,
    goalRewardId,
    rewards: [{ ...PRIZE, heldByMe: ticket === undefined ? 0 : 1, ...prize }],
    redemptions: ticket === undefined ? [] : [{ ...TICKET, ...ticket }],
  })!;

const nothing = () => undefined;
const actionsAt = (step: Step, problem: ShopActions["problem"]): ShopActions => ({
  step,
  open: nothing,
  close: nothing,
  pending: null,
  problem,
  returned: false,
  reserve: async () => undefined,
  cancel: nothing,
  collect: async () => undefined,
  pin: async () => undefined,
});

type Shown = Given &
  Readonly<{
    language?: Language;
    ended?: boolean;
    /** The offer as the player opened it, when the shop has another one by now. */
    opened?: object;
    terms?: boolean;
    back?: boolean;
    /** Why the last call did nothing. */
    problem?: ShopActions["problem"];
  }>;

const sheet = (
  view: ShopView,
  step: Step,
  { language = "en", ended = false, problem = null }: Shown,
) =>
  draw(
    h(SoukSheet, {
      view,
      now: NOW,
      ended,
      tear: "torn",
      again: async () => undefined,
      actions: actionsAt(step, problem),
    }),
    { language },
  );

/** The sheet with the prize on it. */
function offer(given: Shown = {}): string {
  const view = shopWith(given);
  const reward = { ...view.rewards[0]!, ...given.opened };
  const { terms = false, back = false } = given;
  return sheet(view, { stage: "offer", reward, terms, back }, given);
}
/** The sheet with the player's ticket of it. */
const pass = (ticket: object = {}, given: Shown = {}) =>
  sheet(shopWith({ ...given, ticket }), { stage: "ticket", id: TICKET.id }, given);

/** Whether a button can be pressed; undefined when there is none of that name. */
const canPress = (html: string, name: string) => buttonsOf(html).find(([one]) => one === name)?.[1];
const word = (key: MessageKey, language: Language = "en") => MESSAGES[key][language];

beforeEach(() => vi.useRealTimers());

describe.each(LANGUAGES)("a prize on the sheet in %s", (language) => {
  it("says what it costs, what stays, and how long it waits at the desk", () => {
    const html = offer({ language });
    const words = wordsOf(html);
    for (const part of ["market.before", "market.cost", "souk.after"] as const)
      expect(words).toContain(word(part, language));
    expect(words).toMatch(/300.*200.*100/u);
    expect(words).toContain(PRIZE.name[language]);
    expect(words).toContain(DESK.location[language]);
    expect(words).toContain(language === "en" ? "2 hours to pick up" : "مهلة الاستلام: ساعتان");
    expect(words).toContain(word("souk.reserve", language));
    expect(canPress(html, language === "en" ? "Reserve 200 points" : "احجز نقاط: 200")).toBe(true);
  });

  it("shows how far it is when it is too dear, and offers to save for it", () => {
    const html = offer({ language, balance: 50 });
    expect(wordsOf(html)).toContain("150");
    expect(html).toMatch(/role="progressbar"/u);
    expect(wordsOf(html)).toContain(word("goal.pin", language));
    expect(wordsOf(html)).not.toContain(word("souk.reserve", language));
    const goal = wordsOf(offer({ language, balance: 50, goalRewardId: PRIZE.id }));
    expect(goal).toContain(word("souk.earn", language));
    // Nothing can be earned after the event, so nothing is promised.
    const late = wordsOf(offer({ language, balance: 50, goalRewardId: PRIZE.id, ended: true }));
    expect(late).not.toContain(word("souk.earn", language));
  });

  it("gives a code at once, for good", () => {
    const words = wordsOf(offer({ language, prize: { kind: "digital" } }));
    expect(words).toContain(word("souk.codeNow", language));
    expect(words).toContain(word("souk.final", language));
    expect(words).toContain(word("souk.redeem", language));
    expect(words).not.toContain(DESK.location[language]);
  });

  it("shows the three rules before a first reservation, or the organizer's own", () => {
    const terms = { language, terms: true };
    const words = wordsOf(offer(terms));
    for (const rule of ["shop.rulesTitle", "souk.rulePay", "souk.ruleCancel"] as const)
      expect(words).toContain(word(rule, language));
    expect(words).toContain(word("souk.reserve", language));
    const code = wordsOf(offer({ ...terms, prize: { kind: "digital" } }));
    expect(code).toContain(word("souk.final", language));
    expect(code).not.toContain(word("souk.ruleCancel", language));
    const rules = { en: "Show your badge.", ar: "أبرز بطاقتك." };
    const own = wordsOf(offer({ ...terms, shop: { rules } }));
    expect(own).toContain(rules[language]);
    expect(own).not.toContain(word("souk.rulePay", language));
  });

  it("says that its ticket has just gone back", () => {
    expect(wordsOf(offer({ language, back: true }))).toContain(word("souk.cancelled", language));
    expect(wordsOf(offer({ language }))).not.toContain(word("souk.cancelled", language));
  });
});

describe("what stands in the way of a prize", () => {
  it("is said, and there is no button that would be refused", () => {
    const cases = [
      [{ prize: { stockLeft: 0 } }, "shop.soldOut"],
      [{ prize: { perPlayerLimit: 1, heldByMe: 1 } }, "shop.limit"],
      [{ prize: { closesAt: inMinutes(-1) } }, "shop.ended"],
      [{ desk: { state: "finished" } }, "shop.deskFinished"],
      [{ shop: { state: "not_open" } }, "shop.notOpen"],
    ] as const;
    for (const [given, key] of cases) {
      const words = wordsOf(offer(given));
      expect(words).toContain(word(key));
      expect(words).not.toContain(word("souk.reserve"));
      // It still says what it costs, but for what is gone that means nothing any more.
      expect(words.includes("200")).toBe(key !== "shop.soldOut");
    }
    const gone = wordsOf(offer({ prize: { stockLeft: 0 }, balance: 50 }));
    expect(gone).not.toContain("more to go");
  });

  it("is another deal than the player looked at: told before anything can be paid", () => {
    const html = offer({ opened: { price: 150 } });
    expect(html).toMatch(/role="alert"/u);
    expect(wordsOf(html)).toContain(word("market.changed"));
    expect(wordsOf(html)).toContain(word("market.details"));
    expect(wordsOf(html)).not.toContain(word("souk.reserve"));
    expect(wordsOf(offer({ shop: { state: "closed" } }))).toContain(word("rewards.removed"));
  });

  it("says once why nothing was paid: by the server's words, or by the other deal itself", () => {
    const problem = { ar: "تغيّر السعر.", en: "The price changed." };
    expect(wordsOf(offer({ problem }))).toContain(problem.en);
    const changed = wordsOf(offer({ problem, opened: { price: 150 } }));
    expect(changed).toContain(word("market.changed"));
    expect(changed).not.toContain(problem.en);
  });

  it("leads to the desk where nothing is reserved, and never to a reservation", () => {
    const words = wordsOf(offer({ shop: { reservation: false } }));
    expect(words).toContain(word("shop.atDesk"));
    expect(words).toContain(word("heldPrizes.openMyQr"));
    expect(words).not.toContain(word("souk.reserve"));
    expect(words).not.toContain("to pick up");
  });

  it("shows the ticket first when one is reserved, and lets a second one be had", () => {
    const words = wordsOf(offer({ ticket: {} }));
    expect(words).toMatch(new RegExp(`${word("market.pass")}.*${word("souk.reserve")}`, "u"));
    const once = wordsOf(offer({ ticket: {}, prize: { perPlayerLimit: 1 } }));
    expect(once).toContain(word("market.pass"));
    expect(once).not.toContain(word("souk.reserve"));
  });

  it("is the connection: said beside the button, because the sheet covers the page's own word", () => {
    reach.network(false);
    const lost = offer();
    reach.network(true);
    reach.report(true);
    expect(wordsOf(lost)).toContain(word("state.offline"));
    expect(canPress(lost, "Reserve 200 points")).toBe(false);
    expect(wordsOf(offer())).not.toContain(word("state.offline"));
    expect(canPress(offer(), "Reserve 200 points")).toBe(true);
  });

  it("warns when the price touches the ranking, and keeps the good news behind a button", () => {
    expect(wordsOf(offer({ shop: { spendLowersRank: true } }))).toContain(word("shop.lowersRank"));
    expect(wordsOf(offer())).not.toContain(word("market.scoreSafe"));
  });
});

describe.each(LANGUAGES)("a ticket on the sheet in %s", (language) => {
  it("waits at the desk: how long, where, and how to get the prize or to give it back", () => {
    const html = pass({}, { language });
    const words = wordsOf(html);
    expect(papersOf(html)).toEqual(["waiting", "waiting"]);
    expect(words).toContain(word("market.reserved", language));
    expect(words).toContain(DESK.location[language]);
    expect(words).toContain(word("shop.collect", language));
    expect(words).toContain(word("shop.cancel", language));
  });

  it("is of another kind once it was used, and offers nothing more", () => {
    const html = pass({ status: "handed_over", endedAt: inMinutes(-5) }, { language });
    const words = wordsOf(html);
    expect(papersOf(html)).toEqual(["used"]);
    // The desk's seal is on it.
    expect(hasArt(html, "check")).toBe(true);
    expect(words).toContain(word("souk.pickedUp", language));
    for (const key of ["market.reserved", "shop.collect", "shop.cancel"] as const)
      expect(words).not.toContain(word(key, language));
  });

  it("has no seal when the time ran out or it was given back, and says what came back for it", () => {
    const back = MESSAGES["souk.returned"][language].replace("{amount}", "200");
    for (const [status, key, paid] of [
      ["expired", "souk.ranOut", true],
      ["cancelled", "souk.cancelled", true],
      ["something new", "souk.over", false],
    ] as const) {
      const html = pass({ status, endedAt: null }, { language });
      expect(papersOf(html)).toEqual(["used"]);
      expect(hasArt(html, "check")).toBe(false);
      expect(wordsOf(html)).toContain(word(key, language));
      expect(wordsOf(html).includes(back)).toBe(paid);
    }
    // Nothing was paid for an award.
    const award = pass({ status: "expired", source: "rank", rank: 2 }, { language });
    expect(wordsOf(award)).not.toContain(back);
  });

  it("holds a code that reads from left to right and can be copied, marked when it is a test", () => {
    const code = { kind: "digital", status: "delivered", reservedUntil: null, code: "LAMP-7Q2X" };
    const html = pass({ ...code, testCode: true }, { language });
    const [, opening = ""] = /(<[^>]*>)LAMP-7Q2X</u.exec(html) ?? [];
    expect(stylesIn(opening)[0]).toMatchObject({ direction: "ltr" });
    const words = wordsOf(html);
    expect(words).toContain(word("rehearsal.testCode", language));
    expect(words).toContain(word("souk.copyCode", language));
    expect(words).not.toContain(word("shop.cancel", language));
    const lost = wordsOf(pass({ ...code, code: null, codeUnavailable: true }, { language }));
    expect(lost).toContain(word("shop.codeUnavailable", language));
    expect(lost).not.toContain(word("souk.copyCode", language));
  });
});

describe("what a ticket offers", () => {
  it("is to cancel only when the player bought it, also after the shop has closed", () => {
    expect(wordsOf(pass({}, { shop: { state: "closed" } }))).toContain(word("shop.cancel"));
    const ranked = wordsOf(pass({ source: "rank", rank: 2 }));
    expect(ranked).not.toContain(word("shop.cancel"));
    expect(ranked).toContain(MESSAGES["win.rankPrize"].en.replace("{rank}", "2"));
    const quest = wordsOf(pass({ source: "quest" }));
    expect(quest).not.toContain(word("shop.cancel"));
    expect(quest).toContain(word("win.questReward"));
  });

  it("is only to ask again once its time has passed: nobody but the server knows what became of it", () => {
    for (const reservedUntil of [inMinutes(-1), inMinutes(0), "invalid"]) {
      const words = wordsOf(pass({ reservedUntil }));
      expect(words).toContain(word("market.expiring"));
      expect(words).not.toContain(word("shop.cancel"));
      expect(words).not.toContain(word("shop.collect"));
    }
  });

  it("is My QR where the desk begins, and while the desk has it ready", () => {
    for (const html of [
      pass({}, { desk: { confirm: "desk_offer" } }),
      pass({ collectUntil: inMinutes(4) }),
    ]) {
      expect(wordsOf(html)).toContain(word("heldPrizes.openMyQr"));
      expect(canPress(html, word("shop.collect"))).toBeUndefined();
    }
  });

  it("is My QR also past the pickup time, as long as the desk has it ready (ADR-151)", () => {
    const late = { reservedUntil: inMinutes(-1), collectUntil: inMinutes(4) };
    const html = pass(late);
    expect(canPress(html, word("heldPrizes.openMyQr"))).toBe(true);
    const words = wordsOf(html);
    expect(words).toContain(word("shop.collecting"));
    expect(words).not.toContain(word("market.expiring"));
    // 10:04 in the event's own time, not the 9:59 that has passed.
    expect(words).toMatch(/13:04/u);
  });

  it("says until when the desk has it ready, not until when it waits", () => {
    const words = wordsOf(pass({ reservedUntil: inMinutes(17 * 60), collectUntil: inMinutes(4) }));
    expect(words).toContain(word("shop.collecting"));
    expect(words).toMatch(/13:04/u);
    expect(words).not.toMatch(/06:00/u);
    // The five minutes have passed, and it waits as before.
    const waits = pass({ reservedUntil: inMinutes(17 * 60), collectUntil: inMinutes(-1) });
    expect(wordsOf(waits)).toMatch(/06:00/u);
  });

  it("is not to collect while nobody is at the desk", () => {
    expect(canPress(pass(), word("shop.collect"))).toBe(true);
    expect(canPress(pass({}, { desk: { state: "closed" } }), word("shop.collect"))).toBe(false);
  });

  it("is nothing when the shop no longer knows it", () => {
    const view = shopWith({});
    const html = sheet(view, { stage: "ticket", id: "unknown" }, {});
    expect(html).toMatch(/role="alert"/u);
    expect(wordsOf(html)).toContain(word("souk.over"));
  });
});
