import { draw, stylesIn } from "#src/testing/draw.ts";
import { buttonsOf, hasArt, papersOf, wordsOf } from "#src/testing/souk.ts";
import { DEFAULT_TERMS, MESSAGES, type Language, type MessageKey } from "@questify/shared";
import { createElement as h } from "react";
import { Dimensions } from "react-native";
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

/** The width of the phone, or of the page in a browser. */
const page = (width: number) =>
  Dimensions.set({ window: { width, height: 844, scale: 1, fontScale: 1 } } as never);
/** What the name on a ticket says when the focus is on it. */
const head = (html: string) =>
  /<h2(?=[^>]*tabindex="-1")[^>]*aria-label="([^"]*)"/iu.exec(html)?.[1];
/** Whether something of this size is drawn. */
const hasSize = (html: string, width: number, height: number): boolean =>
  stylesIn(html).some(
    (style) => style["width"] === `${width}px` && style["height"] === `${height}px`,
  );

beforeEach(() => {
  vi.useRealTimers();
  page(390);
});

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
    expect(offer({ shop: { reservation: false } })).toContain('data-icon="qr-code-outline"');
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

/** The flag over the picture, that makes a prize the player's goal or no longer: what it says and whether it stands. */
const flagOn = (html: string) => {
  const icon = /data-icon="(flag(?:-outline)?)"/u.exec(html)?.[1];
  const said = (["souk.goal", "goal.pin"] as const).filter((key) => canPress(html, word(key)));
  return { icon, said: said.map((key) => word(key)) };
};
const LOCKED = {
  goalId: "together",
  title: { en: "Light the town", ar: "أضيئوا البلدة" },
  measure: "points",
  threshold: 1000,
  state: "waiting",
  startsAt: inMinutes(-60),
};

describe("the flag that makes a prize the player's goal", () => {
  it("says so in words on a prize that can be paid, and that it is the goal once it is", () => {
    expect(flagOn(offer())).toEqual({ icon: "flag-outline", said: ["Pin as goal"] });
    expect(flagOn(offer({ goalRewardId: PRIZE.id }))).toEqual({ icon: "flag", said: ["Goal"] });
  });

  it("is only the button at the foot while the prize is too dear, and stands above once it is the goal", () => {
    const dear = offer({ balance: 50 });
    expect(flagOn(dear)).toEqual({ icon: undefined, said: ["Pin as goal"] });
    expect(buttonsOf(dear).filter(([name]) => name === "Pin as goal")).toHaveLength(1);
    // Nothing else takes a goal back that is still far away.
    const goal = offer({ balance: 50, goalRewardId: PRIZE.id });
    expect(flagOn(goal)).toEqual({ icon: "flag", said: ["Goal"] });
    expect(canPress(goal, word("souk.earn"))).toBe(true);
  });

  it("stands on a prize that cannot be had yet, because one can save for it", () => {
    for (const given of [
      { prize: { opensAt: inMinutes(60) } },
      { prize: { opensAt: inMinutes(60) }, balance: 50 },
      { prize: { communityLock: LOCKED } },
      { shop: { state: "not_open" } },
    ])
      expect(flagOn(offer(given))).toEqual({ icon: "flag-outline", said: ["Pin as goal"] });
  });

  it("is not offered where there is nothing to save for, but always there to take a goal back", () => {
    for (const given of [
      { prize: { stockLeft: 0 } },
      { prize: { perPlayerLimit: 1, heldByMe: 1 } },
      { prize: { closesAt: inMinutes(-1) } },
      { desk: { state: "finished" } },
      { ended: true },
      { ended: true, balance: 50 },
    ]) {
      expect(flagOn(offer(given))).toEqual({ icon: undefined, said: [] });
      const goal = offer({ ...given, goalRewardId: PRIZE.id });
      expect(flagOn(goal)).toEqual({ icon: "flag", said: ["Goal"] });
    }
  });
});

/** The one button of a ticket that waits: with it the player shows their code at the desk. */
const SHOW = { en: "Show my QR", ar: "اعرض رمزي" } as const;
const SIGN = 'data-icon="qr-code-outline"';

describe.each(LANGUAGES)("a ticket on the sheet in %s", (language) => {
  it("waits at the desk: how long, where, and how to get the prize or to give it back", () => {
    const html = pass({}, { language });
    const words = wordsOf(html);
    expect(papersOf(html)).toEqual(["waiting", "waiting"]);
    expect(words).toContain(word("market.reserved", language));
    expect(words).toContain(DESK.location[language]);
    expect(words).toContain(word("shop.cancel", language));
  });

  it("has the same button however the desk works: to show the code there", () => {
    for (const html of [
      pass({}, { language }),
      pass({}, { language, desk: { confirm: "desk_offer" } }),
      // The desk has it ready for some minutes.
      pass({ collectUntil: inMinutes(4) }, { language }),
    ]) {
      expect(html).toContain(SIGN);
      expect(canPress(html, SHOW[language])).toBe(true);
    }
  });

  it("says without an end that it waits, not what to press", () => {
    const words = wordsOf(pass({ source: "quest", reservedUntil: null }, { language }));
    expect(words).toContain(word("town.waiting", language));
    expect(words.split(SHOW[language])).toHaveLength(2);
  });

  it("is of another kind once it was used, and offers nothing more", () => {
    const html = pass({ status: "handed_over", endedAt: inMinutes(-5) }, { language });
    const words = wordsOf(html);
    expect(papersOf(html)).toEqual(["used"]);
    // The desk's seal is on it.
    expect(hasArt(html, "check")).toBe(true);
    expect(words).toContain(word("souk.pickedUp", language));
    // With its date: a weekday on a receipt could be any week's.
    expect(words).toContain({ en: "1 Jan · 12:55", ar: "1 يناير · 12:55" }[language]);
    for (const key of ["market.reserved", "shop.cancel"] as const)
      expect(words).not.toContain(word(key, language));
    expect(words).not.toContain(SHOW[language]);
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

describe("the picture of a prize", () => {
  it("is whole on its ticket: a square that leaves the name its room", () => {
    for (const [width, side] of [
      [320, 96],
      [390, 144],
      [1280, 160],
    ] as const) {
      page(width);
      expect(hasSize(pass(), side, side)).toBe(true);
      const used = pass({ status: "handed_over", endedAt: inMinutes(-5) });
      expect(hasSize(used, side, side)).toBe(true);
    }
  });

  it("is as wide as the sheet on a phone, and stands beside the words on a wide page", () => {
    expect(hasSize(offer(), 354, 196)).toBe(true);
    page(1280);
    expect(hasSize(offer(), 264, 198)).toBe(true);
  });
});

describe("what a ticket offers", () => {
  it("is help first, and to cancel last, in quiet ink", () => {
    const html = pass();
    const [help, cancel] = [word("help.prizeProblem"), word("shop.cancel")];
    const names = buttonsOf(html).map(([name]) => name);
    expect(names.filter((name) => name === help || name === cancel)).toEqual([help, cancel]);
    const inkOf = (name: string) =>
      stylesIn(html.slice(0, html.indexOf(`>${name}<`))).at(-1)?.["color"];
    expect(inkOf(cancel)).not.toBe(inkOf(help));
  });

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
      expect(words).not.toContain(SHOW.en);
    }
  });

  it("is to show also past the pickup time, as long as the desk has it ready (ADR-151)", () => {
    const late = { reservedUntil: inMinutes(-1), collectUntil: inMinutes(4) };
    const html = pass(late);
    expect(canPress(html, SHOW.en)).toBe(true);
    const words = wordsOf(html);
    expect(words).toContain(word("shop.collecting"));
    expect(words).not.toContain(word("market.expiring"));
    // 10:04 in the event's own time, not the 9:59 that has passed.
    expect(words).toMatch(/13:04/u);
  });

  it("says until when it waits, not the few minutes the desk has it ready: those are the code's", () => {
    const words = wordsOf(pass({ reservedUntil: inMinutes(17 * 60), collectUntil: inMinutes(4) }));
    expect(words).toContain(word("shop.collecting"));
    expect(words).toMatch(/06:00/u);
    expect(words).not.toMatch(/13:04/u);
    // The five minutes have passed, and it waits as before.
    const waits = pass({ reservedUntil: inMinutes(17 * 60), collectUntil: inMinutes(-1) });
    expect(wordsOf(waits)).toMatch(/06:00/u);
  });

  it("is not to show while nobody is at the desk, unless the desk begins by itself or has it ready", () => {
    const closed = { desk: { state: "closed" } };
    expect(canPress(pass({}, closed), SHOW.en)).toBe(false);
    const begins = { desk: { state: "closed", confirm: "desk_offer" } };
    expect(canPress(pass({}, begins), SHOW.en)).toBe(true);
    expect(canPress(pass({ collectUntil: inMinutes(4) }, closed), SHOW.en)).toBe(true);
  });

  it("is named with the news when it was just made, and by its name alone when it is opened", () => {
    expect(head(pass())).toBe(PRIZE.name.en);
    const made = (language: Language) =>
      head(
        sheet(
          shopWith({ ticket: {} }),
          { stage: "ticket", id: TICKET.id, out: "made" },
          { language },
        ),
      );
    expect(made("en")).toBe(`${word("market.reserved")}. ${PRIZE.name.en}`);
    expect(made("ar")).toBe(`${word("market.reserved", "ar")}. ${PRIZE.name.ar}`);
  });

  it("is nothing when the shop no longer knows it", () => {
    const view = shopWith({});
    const html = sheet(view, { stage: "ticket", id: "unknown" }, {});
    expect(html).toMatch(/role="alert"/u);
    expect(wordsOf(html)).toContain(word("souk.over"));
  });
});
