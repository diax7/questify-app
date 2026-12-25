import { MESSAGES } from "@questify/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthedResult, Session } from "#src/api/session.ts";
import { reach } from "#src/api/reach.ts";
import { answered, refused } from "#src/testing/answers.ts";
import { holdClock, router, screen } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { balanceOf, emptyPurses, noteBalance } from "#src/event/purse.ts";
import { emptyTickets, noteTickets, ticketsOf } from "#src/souk/ticket-memory.ts";
import { noteTold } from "#src/souk/yeses.ts";

type Asked = Parameters<Session["request"]>[0];
type Said = AuthedResult | Promise<AuthedResult>;
const LOST: AuthedResult = { kind: "network" };

/** The server: what it says to each kind of call, and what it was asked; and the phone's storage. */
const server = vi.hoisted(() => ({ asked: [] as unknown[], says: {} as Record<string, unknown> }));
const kept = vi.hoisted(() => new Map<string, string>());
const kindOf = ({ method, path }: Asked): string => `${method} ${path.split("/").at(-1)}`;

vi.mock("#src/api/app-session.ts", () => ({
  api: {
    session: {
      request: async (asked: Asked) => {
        server.asked.push(asked);
        const say = server.says[kindOf(asked)] as (() => Said) | undefined;
        return say?.() ?? LOST;
      },
    },
  },
  keyValueStore: {
    getItem: async (key: string) => kept.get(key) ?? null,
    setItem: async (key: string, value: string) => void kept.set(key, value),
    removeItem: async (key: string) => void kept.delete(key),
  },
}));

const { aHome } = await import("#src/testing/home.ts");
const { useDeskTickets } = await import("#src/souk/use-desk-tickets.ts");

const NAME = { en: "Lantern pin", ar: "دبوس فانوس" };
const PASS = {
  id: "pass",
  eventId: "fair",
  event: { en: "Fair", ar: "معرض" },
  kind: "item",
  name: NAME,
  state: "collecting",
  until: "2030-01-01T10:05:00Z",
  source: "shop",
};
const SALE = {
  id: "sale",
  eventId: "fair",
  event: { en: "Fair", ar: "معرض" },
  kind: "item",
  name: NAME,
  price: 40,
  offerUntil: "2030-01-01T10:02:00Z",
  balanceAfter: 60,
  desk: null,
  rules: null,
  justBought: false,
  currency: null,
};
type Desk = Readonly<{
  items?: readonly object[];
  sales?: readonly object[];
  watch?: boolean;
  /** What a server says itself since migration 0271; an older one leaves both out. */
  handedOver?: readonly object[];
  serverNow?: string;
}>;
const desk =
  ({ items = [], sales = [], watch = false, ...says }: Desk) =>
  () =>
    answered({ items, sales, watch, ...says });
/** What changed hands at a desk, as the list says it: the reservation, and the offer it was paid under. */
const handover = (id: string, saleId: string | null = null) => ({
  id,
  eventId: "fair",
  saleId,
  at: "2030-01-01T10:01:00Z",
});
/** The event's shop, with the player's ticket as it stands there. */
const shop = (status: string) => () =>
  answered({
    shop: { state: "open", pickupMinutes: 60, desk: { state: "open" } },
    balance: 100,
    rewards: [],
    redemptions: [{ id: "pass", kind: "item", name: NAME, price: 40, status }],
  });
const HANDED = () => answered({ status: "handed_over", replayed: false });
const PAID = () =>
  answered({ status: "accepted", redemptionId: "r", balance: 60, replayed: false });
/** The sale had ended before the player's yes to it came. */
const GONE = () => refused(410, "sale_gone");
/** What the server says with every no here. */
const WORDS = { ar: "خطأ", en: "Error" };
/** What the desk held out is let go. */
const LET_GO = (): AuthedResult => ({
  kind: "ok",
  status: 204,
  body: undefined,
  headers: new Headers(),
});

/** An answer that comes when the test lets it. */
const slowly = () => {
  const gate: { opens: (answer: AuthedResult) => void } = { opens: () => undefined };
  const answer = new Promise<AuthedResult>((resolve) => {
    gate.opens = resolve;
  });
  return { gate, says: () => answer };
};

const calls = (kind: string) => (server.asked as Asked[]).filter((one) => kindOf(one) === kind);
const keys = () => calls("POST accept").map(({ headers }) => headers?.["idempotency-key"]);
/** How often the desk was looked at. */
const looks = () => calls("GET desk-items").length;
const passes = (ms: number) => () => vi.advanceTimersByTimeAsync(ms);
/** The next look at the desk. */
const BEAT = 3_000;

const open: Array<() => Promise<void>> = [];

/** My QR of a player at the desk. */
async function atTheDesk(first: Desk) {
  server.says["GET desk-items"] = desk(first);
  server.says["GET shop"] ??= shop("reserved");
  const hook = await runHook(useDeskTickets);
  open.push(hook.leaves);
  await hook.does(passes(10));
  const states = () => hook.now().tickets.map(({ state }) => state);
  const press = (takes: boolean) =>
    hook.does(() => hook.now().answer(hook.now().tickets[0]!, takes));
  const wait = (ms = BEAT) => hook.does(passes(ms));
  return { hook, states, press, wait };
}

beforeEach(() => {
  holdClock();
  screen.shown();
  reach.report(true);
  router.replace.mockReset();
  server.asked.length = 0;
  server.says = {};
  kept.clear();
  emptyTickets();
  emptyPurses();
});
afterEach(async () => {
  // A page that stayed open would go on asking in the next test.
  for (const leave of open.splice(0)) await leave();
  vi.useRealTimers();
});

describe("a prize that is collected at the desk (PE-36)", () => {
  it("is torn once the server says that it changed hands, and is not torn again among the rewards", async () => {
    const page = await atTheDesk({ items: [PASS] });
    await page.hook.does(() =>
      noteTickets(
        {
          getItem: async () => null,
          setItem: async () => undefined,
          removeItem: async () => undefined,
        },
        "fair",
        { live: ["pass", "other"] },
      ),
    );
    expect(page.states()).toEqual(["here"]);
    server.says["GET desk-items"] = desk({});
    server.says["GET shop"] = shop("handed_over");
    await page.wait();
    expect(page.states()).toEqual(["taken"]);
    expect(ticketsOf("fair")).toEqual({ live: ["other"], torn: ["pass"] });
    // It lies there until the page is left, and the desk is not asked again.
    const asked = looks();
    await page.wait(60_000);
    expect(page.states()).toEqual(["taken"]);
    expect(looks()).toBe(asked);
  });

  it("only goes when the desk let go of it again", async () => {
    const page = await atTheDesk({ items: [PASS] });
    server.says["GET desk-items"] = desk({});
    await page.wait();
    expect(page.states()).toEqual([]);
  });

  it("goes untorn where no shop will ever tell: switched off, or the event was left (ADR-384)", async () => {
    for (const no of [refused(403, "feature_off"), refused(404, "not_found")]) {
      server.says["GET shop"] = () => no;
      const page = await atTheDesk({ items: [PASS] });
      server.says["GET desk-items"] = desk({});
      await page.wait();
      expect(page.states()).toEqual([]);
      const asked = looks();
      await page.wait(60_000);
      expect(looks()).toBe(asked);
    }
  });

  it("stays whole while nobody can say what became of it, and is asked for again", async () => {
    const page = await atTheDesk({ items: [PASS] });
    server.says["GET desk-items"] = desk({});
    server.says["GET shop"] = () => LOST;
    await page.wait();
    expect(page.states()).toEqual(["left"]);
    server.says["GET shop"] = shop("handed_over");
    await page.wait();
    expect(page.states()).toEqual(["taken"]);
  });
});

describe("what the desk holds out", () => {
  const OFFERED = { ...PASS, state: "offered" };

  it("is accepted with one tap and one key", async () => {
    const page = await atTheDesk({ items: [OFFERED] });
    server.says["POST accept"] = HANDED;
    await page.hook.does(() => {
      const { answer, tickets } = page.hook.now();
      return Promise.all([answer(tickets[0]!, true), answer(tickets[0]!, true)]);
    });
    expect(calls("POST accept")).toHaveLength(1);
    expect(page.states()).toEqual(["taken"]);
  });

  it("asks again with the same key when the answer was lost, and with a new one after a refusal", async () => {
    const page = await atTheDesk({ items: [OFFERED] });
    server.says["POST accept"] = () => LOST;
    await page.press(true);
    expect(page.states()).toEqual(["here"]);
    expect(page.hook.now().problem).toEqual(MESSAGES["join.network"]);
    server.says["POST accept"] = () => refused(409, "offer_over");
    await page.press(true);
    await page.press(true);
    const [lost, again, next] = keys();
    expect(again).toBe(lost);
    expect(next).not.toBe(lost);
  });

  it("goes without a word of a lost connection when Not now had been heard after all", async () => {
    const page = await atTheDesk({ items: [OFFERED] });
    server.says["POST decline"] = () => LOST;
    await page.press(false);
    expect(page.hook.now().problem).toEqual(MESSAGES["join.network"]);
    server.says["GET desk-items"] = desk({});
    await page.wait();
    expect(page.states()).toEqual([]);
    expect(page.hook.now().problem).toBeNull();
  });

  it("keeps the server's words for the player who said yes too late, also once it is gone", async () => {
    const page = await atTheDesk({ items: [OFFERED] });
    server.says["POST accept"] = () => refused(409, "offer_gone");
    await page.press(true);
    server.says["GET desk-items"] = desk({});
    await page.wait();
    expect(page.states()).toEqual([]);
    expect(page.hook.now().problem).toEqual(WORDS);
  });

  it("goes with Not now, and stays gone when an older look at the desk comes in late", async () => {
    const page = await atTheDesk({ items: [OFFERED] });
    const { gate, says } = slowly();
    server.says["GET desk-items"] = says;
    await page.wait();
    server.says["POST decline"] = LET_GO;
    await page.press(false);
    expect(page.states()).toEqual([]);
    await page.hook.does(() => gate.opens(answered({ items: [OFFERED], sales: [] })));
    expect(page.states()).toEqual([]);
  });

  it("is torn by the answer to the same yes when the first was lost, also without a shop", async () => {
    server.says["GET shop"] = () => refused(403, "feature_off");
    const page = await atTheDesk({ items: [OFFERED] });
    server.says["POST accept"] = () => LOST;
    await page.press(true);
    server.says["GET desk-items"] = desk({});
    server.says["POST accept"] = HANDED;
    await page.wait();
    expect(page.states()).toEqual(["taken"]);
    expect(new Set(keys()).size).toBe(1);
  });

  it("changes hands only by the server's own word: another page's answer is a lost one", async () => {
    const page = await atTheDesk({ items: [OFFERED] });
    for (const foreign of [answered(undefined), answered("<html>"), answered({ status: "ok" })]) {
      server.says["POST accept"] = () => foreign;
      await page.press(true);
      expect(page.states()).toEqual(["here"]);
      expect(page.hook.now().problem).toEqual(MESSAGES["join.network"]);
    }
    expect(new Set(keys()).size).toBe(1);
  });

  it("leads a player who is signed out to Questify's home, by a tap or by itself", async () => {
    const page = await atTheDesk({ items: [OFFERED] });
    server.says["POST accept"] = () => ({ kind: "signed_out" });
    await page.press(true);
    expect(router.replace).toHaveBeenCalledWith("/home");
    router.replace.mockReset();
    server.says["GET desk-items"] = () => ({ kind: "signed_out" });
    await page.wait();
    expect(router.replace).toHaveBeenCalledWith("/home");
  });
});

describe("what the desk sells (FR-1834)", () => {
  it("is paid once, also when the answer was lost and the desk no longer lists it", async () => {
    const page = await atTheDesk({ sales: [SALE] });
    server.says["POST accept"] = () => LOST;
    await page.press(true);
    server.says["GET desk-items"] = desk({});
    await page.wait();
    expect(page.states()).toEqual(["left"]);
    server.says["POST accept"] = PAID;
    await page.wait();
    expect(page.states()).toEqual(["taken"]);
    expect(page.hook.now().problem).toBeNull();
    expect(new Set(keys()).size).toBe(1);
  });

  it("goes when the desk takes it back, and nothing is asked", async () => {
    const page = await atTheDesk({ sales: [SALE] });
    server.says["GET desk-items"] = desk({});
    await page.wait();
    expect(page.states()).toEqual([]);
    expect(calls("POST accept")).toHaveLength(0);
  });

  it("is asked about once when the tap and a look at the desk meet", async () => {
    const page = await atTheDesk({ sales: [SALE] });
    const { gate, says } = slowly();
    server.says["POST accept"] = says;
    server.says["GET desk-items"] = desk({});
    await page.hook.does(() => {
      void page.hook.now().answer(page.hook.now().tickets[0]!, true);
    });
    await page.wait();
    expect(page.states()).toEqual(["left"]);
    await page.hook.does(() => gate.opens(PAID()));
    expect(page.states()).toEqual(["taken"]);
    expect(calls("POST accept")).toHaveLength(1);
  });
});

/** The player said yes to the first of these when its offer was over already. */
async function tooLate(first: Desk) {
  const page = await atTheDesk({ ...first, watch: true });
  server.says["POST accept"] = () => refused(409, "offer_gone");
  await page.press(true);
  const lists = async (now: Desk) => {
    server.says["GET desk-items"] = desk({ ...now, watch: true });
    await page.wait();
    return page.hook.now().problem;
  };
  return { ...page, lists };
}

describe("why a yes did nothing", () => {
  const OFFERED = { ...PASS, state: "offered", until: "2030-01-01T10:02:00Z" };
  /** Held out once more. A reservation keeps its id, so only the end of the offer is another one. */
  const AGAIN = { ...OFFERED, until: "2030-01-01T10:06:00Z" };
  const next = (id: string) => ({ ...OFFERED, id });

  it.each([
    ["at once", []],
    ["after a while without it", [{}]],
    ["after it only lay ready", [{ items: [{ ...PASS, until: AGAIN.until }] }]],
  ] as const)(
    "is not said over the same prize once the desk holds it out again: %s",
    async (_, between) => {
      const { lists, states } = await tooLate({ items: [OFFERED] });
      for (const list of between) expect(await lists(list)).toEqual(WORDS);
      expect(await lists({ items: [AGAIN] })).toBeNull();
      expect(states()).toEqual(["here"]);
      // Nor does it come back when that offer goes as well.
      expect(await lists({})).toBeNull();
      expect(states()).toEqual([]);
    },
  );

  it("can be read beside what lay there all along, until the desk brings something new", async () => {
    const { lists, states } = await tooLate({ items: [OFFERED, next("other")] });
    expect(await lists({ items: [next("other")] })).toEqual(WORDS);
    expect(states()).toEqual(["here"]);
    expect(await lists({ items: [next("other")] })).toEqual(WORDS);
    expect(await lists({ items: [next("other"), next("third")] })).toBeNull();
  });

  it.each([
    [
      "is said also beside what the desk brought while the yes was on its way",
      next("other"),
      WORDS,
    ],
    ["is not said when the desk held the same prize out again by then", AGAIN, null],
  ] as const)("%s", async (_, meanwhile, said) => {
    const page = await atTheDesk({ items: [OFFERED], watch: true });
    const { gate, says } = slowly();
    server.says["POST accept"] = says;
    await page.hook.does(() => {
      void page.hook.now().answer(page.hook.now().tickets[0]!, true);
    });
    server.says["GET desk-items"] = desk({ items: [meanwhile], watch: true });
    await page.wait();
    await page.hook.does(() => gate.opens(refused(409, "offer_gone")));
    expect(page.hook.now().problem).toEqual(said);
    // And it can be read: the next look at the desk brings nothing new.
    await page.wait();
    expect(page.states()).toEqual(["here"]);
    expect(page.hook.now().problem).toEqual(said);
  });

  it("goes with a prize that only lies ready as well, which has no button to take it away", async () => {
    const { lists } = await tooLate({ sales: [SALE] });
    expect(await lists({})).toEqual(WORDS);
    expect(await lists({ items: [PASS] })).toBeNull();
  });
});

/** The page after the player has pressed Pay and the answer was lost; the desk lists nothing any more. */
async function unheard() {
  const page = await atTheDesk({ sales: [SALE] });
  server.says["POST accept"] = () => LOST;
  await page.press(true);
  server.says["GET desk-items"] = desk({});
  return page;
}
/** What the player told the desk, in its order. */
const answers = () =>
  (server.asked as Asked[]).map(kindOf).filter((kind) => kind.startsWith("POST"));

describe("a payment nobody heard of", () => {
  it("is never made after Not now: the offer is let go before the same payment is asked about", async () => {
    const page = await unheard();
    server.says["POST decline"] = LET_GO;
    server.says["POST accept"] = GONE;
    await page.press(false);
    expect(answers()).toEqual(["POST accept", "POST decline", "POST accept"]);
    expect(new Set(keys()).size).toBe(1);
    expect(page.states()).toEqual([]);
    expect(page.hook.now().problem).toBeNull();
  });

  it("is not told after Not now when it had not gone through, also when the list is quicker than the answer", async () => {
    const page = await unheard();
    const { gate, says } = slowly();
    server.says["POST decline"] = says;
    server.says["POST accept"] = GONE;
    await page.hook.does(() => {
      void page.hook.now().answer(page.hook.now().tickets[0]!, false);
    });
    await page.wait();
    expect(page.states()).toEqual([]);
    expect(page.hook.now().problem).toBeNull();
    await page.hook.does(() => gate.opens(LET_GO()));
    await page.wait();
    expect(page.states()).toEqual([]);
    expect(page.hook.now()).toMatchObject({ pressed: null, problem: null });
  });

  it("is told again when the player says yes once more after a Not now that came to nothing", async () => {
    const page = await unheard();
    server.says["GET desk-items"] = desk({ sales: [SALE] });
    await page.press(false);
    await page.press(true);
    server.says["GET desk-items"] = desk({});
    server.says["POST accept"] = GONE;
    await page.wait();
    expect(page.states()).toEqual([]);
    expect(page.hook.now().problem).toEqual(WORDS);
    expect(new Set(keys()).size).toBe(1);
  });

  it("is not told over the next thing the desk holds out, whether that comes later or at once", async () => {
    const next = { ...SALE, id: "next" };
    const page = await unheard();
    server.says["POST accept"] = GONE;
    await page.wait();
    expect(page.hook.now().problem).toEqual(WORDS);
    server.says["GET desk-items"] = desk({ sales: [next] });
    // Nothing lies there, so the desk is asked again when the player asks.
    await page.hook.does(() => page.hook.now().again());
    expect(page.states()).toEqual(["here"]);
    expect(page.hook.now().problem).toBeNull();
    await page.hook.leaves();
    emptyTickets();

    const second = await unheard();
    server.says["POST accept"] = GONE;
    server.says["GET desk-items"] = desk({ sales: [next] });
    await second.wait();
    expect(second.states()).toEqual(["here"]);
    expect(second.hook.now().problem).toBeNull();
  });

  it("is not told over the next thing either when it is only learnt a look later", async () => {
    const page = await unheard();
    server.says["GET desk-items"] = desk({ sales: [{ ...SALE, id: "next" }] });
    await page.wait();
    // Until then the loss is still said: that payment lies there as well.
    expect(page.states()).toEqual(["left", "here"]);
    expect(page.hook.now().problem).toEqual(MESSAGES["join.network"]);
    server.says["POST accept"] = GONE;
    await page.wait();
    expect(page.states()).toEqual(["here"]);
    expect(page.hook.now().problem).toBeNull();
  });

  it("is told in the server's words when it did not go through, in the place of the loss", async () => {
    const page = await unheard();
    expect(page.hook.now().problem).toEqual(MESSAGES["join.network"]);
    server.says["POST accept"] = GONE;
    await page.wait();
    expect(page.states()).toEqual([]);
    expect(page.hook.now().problem).toEqual(WORDS);
    // The same for a player who has left the page in between.
    await page.hook.leaves();
    const second = await unheard();
    await second.hook.leaves();
    server.says["POST accept"] = GONE;
    const back = await atTheDesk({});
    expect(back.states()).toEqual([]);
    expect(back.hook.now().problem).toEqual(WORDS);
  });

  it("is told all the same after a no that is not about it", async () => {
    for (const no of [
      refused(429, "too_many_requests"),
      refused(403, "unknown_error", {}, null),
      refused(403, "legal_acceptance_required"),
      refused(404, "event_unavailable"),
    ]) {
      server.asked.length = 0;
      const page = await unheard();
      server.says["POST accept"] = () => no;
      await page.wait();
      expect(page.states()).toEqual(["left"]);
      server.says["POST accept"] = PAID;
      await page.wait();
      expect(page.states()).toEqual(["taken"]);
      expect(page.hook.now().problem).toBeNull();
      expect(new Set(keys()).size).toBe(1);
      await page.hook.leaves();
      emptyTickets();
    }
  });

  it("is told after Not now when it had gone through", async () => {
    const page = await unheard();
    server.says["POST decline"] = LET_GO;
    server.says["POST accept"] = PAID;
    await page.press(false);
    expect(page.states()).toEqual(["taken"]);
  });

  it("is not asked about while nobody knows that the offer was let go", async () => {
    for (const lost of [LOST, refused(429, "too_many_requests"), answered("<html>")]) {
      const page = await unheard();
      server.says["GET desk-items"] = desk({ sales: [SALE] });
      server.says["POST decline"] = () => lost;
      const before = calls("POST accept").length;
      await page.press(false);
      await page.wait();
      expect(calls("POST accept")).toHaveLength(before);
      expect(page.states()).toEqual(["here"]);
      expect(page.hook.now().problem).not.toBeNull();
      await page.hook.leaves();
      emptyTickets();
    }
  });

  it("is still there when the page is opened again, and is asked about then", async () => {
    const first = await unheard();
    await first.hook.leaves();
    server.says["POST accept"] = PAID;
    const { gate, says } = slowly();
    server.says["GET desk-items"] = says;
    const hook = await runHook(useDeskTickets);
    open.push(hook.leaves);
    const states = () => hook.now().tickets.map(({ state }) => state);
    expect(states()).toEqual(["left"]);
    await hook.does(() => gate.opens(desk({})()));
    await hook.does(passes(10));
    expect(states()).toEqual(["taken"]);
    expect(new Set(keys()).size).toBe(1);
    // It is known now, so the next visit starts without it.
    await hook.leaves();
    const next = await atTheDesk({});
    expect(next.states()).toEqual([]);
  });

  it("is told by the next page when the player went while it was asked about once more", async () => {
    for (const [answer, states, words] of [
      [PAID, ["taken"], null],
      [GONE, [], WORDS],
    ] as const) {
      const first = await unheard();
      const { gate, says } = slowly();
      server.says["POST accept"] = says;
      await first.wait();
      expect(first.states()).toEqual(["left"]);
      await first.hook.leaves();
      gate.opens(answer());
      server.says["POST accept"] = answer;
      const back = await atTheDesk({});
      expect(back.states()).toEqual(states);
      expect(back.hook.now().problem).toEqual(words);
      await back.hook.leaves();
      emptyTickets();
    }
  });

  it("is still open when Not now came to nothing", async () => {
    const page = await unheard();
    server.says["GET desk-items"] = desk({ sales: [SALE] });
    server.says["POST decline"] = () => refused(404, "not_found");
    await page.press(false);
    await page.hook.leaves();
    server.says["POST accept"] = PAID;
    const back = await atTheDesk({});
    expect(back.states()).toEqual(["taken"]);
    expect(new Set(keys()).size).toBe(1);
  });

  it("is nobody's once the player has signed out", async () => {
    const page = await unheard();
    await page.hook.leaves();
    emptyTickets();
    const next = await atTheDesk({});
    expect(next.states()).toEqual([]);
    expect(calls("POST accept")).toHaveLength(1);
  });
});

/** Pressed, and the page has gone before the answer came. */
async function leavesWithYes(first: Desk) {
  const page = await atTheDesk(first);
  const { gate, says } = slowly();
  server.says["POST accept"] = says;
  await page.hook.does(() => {
    void page.hook.now().answer(page.hook.now().tickets[0]!, true);
  });
  await page.hook.leaves();
  return gate;
}

describe("a player who leaves the page while the yes is on its way", () => {
  const OFFERED = { ...PASS, state: "offered" };
  it("finds the payment told on the next visit, and once", async () => {
    const gate = await leavesWithYes({ sales: [SALE] });
    gate.opens(PAID());
    server.says["POST accept"] = PAID;
    const back = await atTheDesk({});
    expect(back.states()).toEqual(["taken"]);
    expect(new Set(keys()).size).toBe(1);
    await back.hook.leaves();
    const next = await atTheDesk({});
    expect(next.states()).toEqual([]);
  });

  it("finds it told as well when the answer is quicker than the list of the next page", async () => {
    const gate = await leavesWithYes({ sales: [SALE] });
    const list = slowly();
    server.says["GET desk-items"] = list.says;
    const hook = await runHook(useDeskTickets);
    open.push(hook.leaves);
    await hook.does(() => gate.opens(PAID()));
    server.says["POST accept"] = PAID;
    expect(hook.now().tickets.map(({ state }) => state)).toEqual(["left"]);
    await hook.does(() => list.gate.opens(desk({})()));
    await hook.does(passes(10));
    expect(hook.now().tickets.map(({ state }) => state)).toEqual(["taken"]);
  });

  it("is told why it did not go through, in the server's words", async () => {
    const gate = await leavesWithYes({ sales: [SALE] });
    gate.opens(GONE());
    server.says["POST accept"] = GONE;
    const back = await atTheDesk({});
    expect(back.states()).toEqual([]);
    expect(back.hook.now().problem).toEqual(WORDS);
  });

  it("sees the tear of a prize they took, which no page has shown yet", async () => {
    const gate = await leavesWithYes({ items: [OFFERED] });
    gate.opens(HANDED());
    server.says["POST accept"] = HANDED;
    // Nobody has seen it torn, so the rewards may still tear it.
    expect(ticketsOf("fair")?.torn).toBeUndefined();
    const back = await atTheDesk({});
    expect(back.states()).toEqual(["taken"]);
    expect(ticketsOf("fair")?.torn).toEqual(["pass"]);
  });

  it("does not see it torn again once the rewards have torn it", async () => {
    const gate = await leavesWithYes({ items: [OFFERED] });
    gate.opens(HANDED());
    noteTold("pass");
    const back = await atTheDesk({});
    expect(back.states()).toEqual([]);
  });
});

describe("an answer that is given up when the desk has long let go", () => {
  it("leaves no word of a lost connection where nothing is left to answer", async () => {
    const page = await atTheDesk({ sales: [SALE] });
    const { gate, says } = slowly();
    server.says["POST decline"] = says;
    await page.hook.does(() => {
      void page.hook.now().answer(page.hook.now().tickets[0]!, false);
    });
    server.says["GET desk-items"] = desk({});
    await page.wait();
    expect(page.states()).toEqual([]);
    await page.hook.does(() => gate.opens(LOST));
    expect(page.hook.now()).toMatchObject({ pressed: null, problem: null });
  });

  it("leaves none over the ticket of a payment that went through", async () => {
    const page = await unheard();
    const { gate, says } = slowly();
    server.says["POST decline"] = says;
    server.says["POST accept"] = PAID;
    await page.hook.does(() => {
      void page.hook.now().answer(page.hook.now().tickets[0]!, false);
    });
    await page.wait();
    expect(page.states()).toEqual(["taken"]);
    await page.hook.does(() => gate.opens(LOST));
    expect(page.hook.now()).toMatchObject({ pressed: null, problem: null });
  });
});

describe("how often My QR asks the desk", () => {
  it("asks as long as something is there, and only while the page is looked at", async () => {
    const page = await atTheDesk({ items: [PASS] });
    await page.wait(10 * 60_000);
    expect(looks()).toBeGreaterThan(150);
    await page.hook.does(screen.covered);
    const before = looks();
    await page.wait(60_000);
    expect(looks()).toBe(before);
  });

  it("asks for three minutes while a desk may hold something out, then only on request", async () => {
    const page = await atTheDesk({ watch: true });
    await page.wait(2 * 60_000);
    expect(page.hook.now().stopped).toBe(false);
    await page.wait(70_000);
    expect(page.hook.now().stopped).toBe(true);
    const before = looks();
    await page.wait(60_000);
    expect(looks()).toBe(before);
    await page.hook.does(() => page.hook.now().again());
    expect(page.hook.now().stopped).toBe(false);
    await page.wait();
    expect(looks()).toBeGreaterThan(before + 1);
  });

  it("asks once where the desk starts by itself", async () => {
    const page = await atTheDesk({});
    await page.wait(5 * 60_000);
    expect(looks()).toBe(1);
    expect(page.hook.now().stopped).toBe(false);
  });
});

describe("a server whose list says itself what changed hands", () => {
  const OFFERED = { ...PASS, state: "offered" };

  it("tears a ticket by that word alone: the event's shop is not asked again", async () => {
    const page = await atTheDesk({ items: [PASS], handedOver: [] });
    const asked = calls("GET shop").length;
    server.says["GET shop"] = () => refused(403, "feature_off");
    server.says["GET desk-items"] = desk({ handedOver: [handover("pass")] });
    await page.wait();
    expect(page.states()).toEqual(["taken"]);
    expect(ticketsOf("fair")?.torn).toEqual(["pass"]);
    expect(calls("GET shop")).toHaveLength(asked);
  });

  it("lets one go at once that only waits again, also when no shop could say so", async () => {
    const page = await atTheDesk({ items: [PASS], handedOver: [] });
    const asked = calls("GET shop").length;
    server.says["GET shop"] = () => LOST;
    // Another prize was handed over, and one with this number was sold: neither is this ticket.
    server.says["GET desk-items"] = desk({ handedOver: [handover("other", "pass")] });
    await page.wait();
    expect(page.states()).toEqual([]);
    expect(calls("GET shop")).toHaveLength(asked);
  });

  it("tells a payment whose answer was lost without asking for it again, and only once", async () => {
    const page = await atTheDesk({ sales: [SALE], handedOver: [] });
    server.says["POST accept"] = () => LOST;
    await page.press(true);
    server.says["GET desk-items"] = desk({ handedOver: [handover("reservation", "sale")] });
    await page.wait();
    expect(page.states()).toEqual(["taken"]);
    expect(page.hook.now().problem).toBeNull();
    expect(calls("POST accept")).toHaveLength(1);
    await page.hook.leaves();
    const next = await atTheDesk({ handedOver: [handover("reservation", "sale")] });
    expect(next.states()).toEqual([]);
  });

  it("still asks for the server's words when a yes nobody heard of is not on that list", async () => {
    const page = await atTheDesk({ sales: [SALE], handedOver: [] });
    server.says["POST accept"] = () => LOST;
    await page.press(true);
    server.says["GET desk-items"] = desk({ handedOver: [] });
    server.says["POST accept"] = GONE;
    await page.wait();
    expect(page.states()).toEqual([]);
    expect(page.hook.now().problem).toEqual(WORDS);
    expect(new Set(keys()).size).toBe(1);
  });

  it("leaves a torn ticket torn when the answer to Not now comes after it", async () => {
    const page = await atTheDesk({ items: [OFFERED], handedOver: [] });
    server.says["POST accept"] = () => LOST;
    await page.press(true);
    const { gate, says } = slowly();
    server.says["POST decline"] = says;
    await page.hook.does(() => {
      void page.hook.now().answer(page.hook.now().tickets[0]!, false);
    });
    server.says["GET desk-items"] = desk({ handedOver: [handover("pass")] });
    await page.wait();
    expect(page.states()).toEqual(["taken"]);
    await page.hook.does(() => gate.opens(LET_GO()));
    expect(page.states()).toEqual(["taken"]);
    expect(page.hook.now()).toMatchObject({ pressed: null, problem: null });
    expect(ticketsOf("fair")?.torn).toEqual(["pass"]);
  });

  it("takes a list that names nothing it can read for one of an older server", async () => {
    const page = await atTheDesk({ items: [PASS] });
    server.says["GET shop"] = shop("handed_over");
    server.says["GET desk-items"] = () => answered({ items: [], sales: [], handedOver: "none" });
    await page.wait();
    expect(page.states()).toEqual(["taken"]);
  });
});

/** A clock that is this far ahead of the phone's. */
const at = (ms: number) => new Date(Date.now() + ms).toISOString();

describe("the clock of an offer", () => {
  it("is the server's, also on a phone whose own clock is wrong, and the phone's with an older server", async () => {
    const page = await atTheDesk({ items: [PASS], serverNow: at(90_000) });
    expect(page.hook.now().aheadMs).toBe(90_000);
    const older = await atTheDesk({ items: [PASS] });
    expect(older.hook.now().aheadMs).toBe(0);
  });

  it("follows a clock that was put right, also by a little", async () => {
    const page = await atTheDesk({ items: [PASS], serverNow: at(20_000) });
    // The next look comes after 1.99 seconds.
    server.says["GET desk-items"] = desk({ items: [PASS], serverNow: at(1_990) });
    await page.wait(2_000);
    expect(page.hook.now().aheadMs).toBe(0);
  });

  it("does not jump back with an answer that was long on its way", async () => {
    const page = await atTheDesk({ items: [PASS], serverNow: at(20_000) });
    const { gate, says } = slowly();
    server.says["GET desk-items"] = says;
    await page.wait(2_000);
    const answer = desk({ items: [PASS], serverNow: at(20_000) })();
    await page.wait(1_500);
    await page.hook.does(() => gate.opens(answer));
    expect(page.hook.now().aheadMs).toBe(20_000);
  });
});

describe("what can be spent after a purchase at the desk", () => {
  it("is asked for, so every tab of the event says it", async () => {
    noteBalance("fair", 100);
    const page = await atTheDesk({ sales: [SALE] });
    server.says["POST accept"] = PAID;
    server.says["GET home"] = () => answered(aHome(60));
    await page.press(true);
    await page.wait(10);
    expect(balanceOf("fair")).toBe(60);
  });

  it("is asked for also when the player went before the answer, or only the list tells of it", async () => {
    noteBalance("fair", 100);
    server.says["GET home"] = () => answered(aHome(60));
    const gate = await leavesWithYes({ sales: [SALE] });
    gate.opens(PAID());
    await passes(10)();
    expect(balanceOf("fair")).toBe(60);
    noteTold("sale");
    server.says["GET home"] = () => answered(aHome(20));
    const page = await atTheDesk({ sales: [{ ...SALE, id: "next" }], handedOver: [] });
    server.says["GET desk-items"] = desk({ handedOver: [handover("reservation", "next")] });
    await page.wait();
    expect(balanceOf("fair")).toBe(20);
  });

  it("is not asked for when a sale went unpaid", async () => {
    noteBalance("fair", 100);
    const page = await atTheDesk({ sales: [SALE] });
    server.says["POST decline"] = LET_GO;
    await page.press(false);
    expect(page.states()).toEqual([]);
    const late = await atTheDesk({ sales: [SALE] });
    server.says["POST accept"] = GONE;
    await late.press(true);
    server.says["GET desk-items"] = desk({ handedOver: [] });
    await late.wait();
    expect(late.states()).toEqual([]);
    expect(calls("GET home")).toHaveLength(0);
  });

  it("is not asked for when nothing was paid, nor where this phone shows no purse", async () => {
    noteBalance("fair", 100);
    const page = await atTheDesk({ items: [{ ...PASS, state: "offered" }] });
    server.says["POST accept"] = HANDED;
    await page.press(true);
    emptyPurses();
    const next = await atTheDesk({ sales: [SALE] });
    server.says["POST accept"] = PAID;
    await next.press(true);
    expect(calls("GET home")).toHaveLength(0);
    expect(balanceOf("fair")).toBeNull();
  });
});
