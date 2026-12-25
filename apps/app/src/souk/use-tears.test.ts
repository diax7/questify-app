import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { holdClock, screen } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { sheetOpened } from "#src/components/sheet-count.ts";
import { beat } from "#src/motion/timing.ts";
import type { ShopView } from "#src/event/shop-api.ts";
import type { Held } from "#src/souk/desk-tickets.ts";
import { emptyTickets, noteTorn, ticketsOf } from "#src/souk/ticket-memory.ts";
import { sayYes, untoldYeses } from "#src/souk/yeses.ts";
import { answered } from "#src/testing/answers.ts";

const phone = vi.hoisted(() => ({ kept: new Map<string, string>(), still: false }));
const store = vi.hoisted(() => ({
  getItem: async (key: string) => phone.kept.get(key) ?? null,
  setItem: async (key: string, value: string) => void phone.kept.set(key, value),
  removeItem: async (key: string) => void phone.kept.delete(key),
}));
vi.mock("#src/api/app-session.ts", () => ({ keyValueStore: store }));
vi.mock("#src/motion/settings.ts", () => ({ useReduceMotion: () => phone.still }));

const { useTears } = await import("#src/souk/use-tears.ts");

type Tickets = ShopView["redemptions"];
const ticket = (id: string, status: string) => ({ id, status }) as unknown as Tickets[number];
const passes = (ms: number) => () => vi.advanceTimersByTimeAsync(ms);
/** A desk that hands over whatever the player says yes to. */
const DESK = { request: async () => answered({ status: "handed_over", replayed: false }) };

/** Every page that was opened. Two at once would never agree on what waits, so none outlives its test. */
const pages: (() => Promise<void>)[] = [];

/** The page of an event with these tickets, one of them `open` on its sheet; what the server says later is put in `list`. */
async function lane(list: Tickets, open?: string) {
  const shopOf = (redemptions: Tickets) => ({ redemptions }) as unknown as ShopView;
  const shown = { shop: shopOf(list), open: open as string | undefined };
  /** The tickets at the head of the lane, each time it was drawn. */
  const heads: string[] = [];
  const hook = await runHook(() => {
    const tears = useTears("fair", shown.shop, shown.open);
    const head = tears.view.redemptions.filter(
      ({ id, status }) => status === "reserved" || tears.torn.includes(id),
    );
    heads.push(head.map(({ id }) => `${id} ${tears.tearOf(id)}`).join(", "));
    return tears;
  });
  pages.push(hook.leaves);
  const says = async (next: Tickets) => {
    shown.shop = shopOf(next);
    await hook.draws();
  };
  /** The sheet of the page falls. */
  const closes = async () => {
    shown.open = undefined;
    await hook.draws();
  };
  const states = () => hook.now().view.redemptions.map(({ status }) => status);
  return { hook, says, closes, states, heads };
}

beforeEach(() => {
  holdClock();
  screen.shown();
  phone.kept.clear();
  phone.still = false;
  emptyTickets();
});
afterEach(async () => {
  for (const leaves of pages.splice(0)) await leaves();
  vi.useRealTimers();
});

describe("the tear of a ticket", () => {
  it("is the only one, also when the player had said yes under My QR and left before it was torn there", async () => {
    const held = { from: "pass", item: { id: "a" } } as unknown as Held;
    await sayYes(DESK, held);
    const page = await lane([ticket("a", "reserved")]);
    expect(untoldYeses()).toEqual([held]);
    await page.says([ticket("a", "handed_over")]);
    expect(page.hook.now().torn).toEqual(["a"]);
    expect(untoldYeses()).toEqual([]);
    await page.hook.leaves();
  });

  it("plays once when the desk has taken it: seen whole first, then torn, then it lies there", async () => {
    const { hook, says } = await lane([ticket("a", "reserved"), ticket("b", "reserved")]);
    expect(hook.now().torn).toEqual([]);
    await says([ticket("a", "handed_over"), ticket("b", "reserved")]);
    expect(hook.now().torn).toEqual(["a"]);
    expect(hook.now().tearOf("a")).toBe("whole");
    await hook.does(passes(beat.reveal));
    expect(hook.now().tearOf("a")).toBe("tears");
    await hook.does(passes(beat.story));
    expect(hook.now().tearOf("a")).toBe("torn");

    // A second one is torn by itself; the first stays as it is.
    await says([ticket("a", "handed_over"), ticket("b", "handed_over")]);
    expect(hook.now().torn).toEqual(["a", "b"]);
    expect(hook.now().tearOf("a")).toBe("torn");
    expect(hook.now().tearOf("b")).toBe("whole");
    await hook.leaves();
  });

  it("never leaves its place before it is torn, so the row of tickets is not built again", async () => {
    const { hook, says, heads } = await lane([ticket("a", "reserved")]);
    heads.length = 0;
    await says([ticket("a", "handed_over")]);
    await hook.does(passes(beat.reveal));
    expect([...new Set(heads)]).toEqual(["a whole", "a tears"]);
    // The same for one that was taken while the player was under My QR.
    await says([ticket("a", "handed_over"), ticket("b", "reserved")]);
    await hook.does(screen.covered);
    heads.length = 0;
    await says([ticket("a", "handed_over"), ticket("b", "handed_over")]);
    await hook.does(screen.shown);
    expect([...new Set(heads)]).toEqual(["b whole"]);
    await hook.leaves();
  });

  it("plays for what happened at the desk while the app was closed, and never twice", async () => {
    const before = await lane([ticket("a", "reserved")]);
    await before.hook.leaves();
    emptyTickets();
    const { hook } = await lane([ticket("a", "handed_over")]);
    expect(hook.now().torn).toEqual(["a"]);
    // Forgotten as it starts, so a page that is left in the middle does not begin again.
    expect(ticketsOf("fair")).toEqual({ live: [] });
    await hook.leaves();
    emptyTickets();
    const again = await lane([ticket("a", "handed_over")]);
    expect(again.hook.now().torn).toEqual([]);
    expect(again.hook.now().tearOf("a")).toBe("torn");
    await again.hook.leaves();
  });

  it("does not play for what was used before this phone knew the event, or was given back", async () => {
    const { hook, says } = await lane([ticket("old", "handed_over"), ticket("a", "reserved")]);
    expect(hook.now().torn).toEqual([]);
    await says([ticket("old", "handed_over"), ticket("a", "cancelled")]);
    expect(hook.now().torn).toEqual([]);
    expect(ticketsOf("fair")).toEqual({ live: [] });
    await hook.leaves();
  });

  it("waits until the player looks at the page, with nothing else over it", async () => {
    const { hook, says } = await lane([ticket("a", "reserved")]);
    /** Whole in its place, and remembered as one that waits. */
    const waits = () => {
      expect(hook.now().tearOf("a")).toBe("whole");
      expect(ticketsOf("fair")).toEqual({ live: ["a"] });
    };
    await hook.does(screen.covered);
    await says([ticket("a", "handed_over")]);
    await hook.does(passes(beat.reveal + beat.story));
    waits();
    const closes = sheetOpened();
    await hook.does(screen.shown);
    waits();
    await hook.does(closes);
    expect(ticketsOf("fair")).toEqual({ live: [] });
    await hook.does(passes(beat.reveal));
    expect(hook.now().tearOf("a")).toBe("tears");
    // Once the player has gone, it lies with the used ones.
    await hook.does(screen.covered);
    expect(hook.now().torn).toEqual([]);
    await hook.leaves();
  });

  it("plays on the page's own open ticket", async () => {
    const closes = sheetOpened();
    const { hook, says } = await lane([ticket("a", "reserved")], "a");
    await says([ticket("a", "handed_over")]);
    expect(hook.now().tearOf("a")).toBe("whole");
    closes();
    await hook.leaves();
  });

  it("waits under another open ticket, where nobody would see it", async () => {
    const falls = sheetOpened();
    const page = await lane([ticket("a", "reserved"), ticket("b", "reserved")], "a");
    await page.says([ticket("a", "reserved"), ticket("b", "handed_over")]);
    expect(page.hook.now().tearOf("b")).toBe("whole");
    // Both are remembered, so the other one is torn once its turn comes, also after the app was closed.
    expect(ticketsOf("fair")).toEqual({ live: ["a", "b"] });
    await page.says([ticket("a", "handed_over"), ticket("b", "handed_over")]);
    expect(ticketsOf("fair")).toEqual({ live: ["b"] });
    await page.hook.does(passes(beat.reveal));
    expect(["a", "b"].map(page.hook.now().tearOf)).toEqual(["tears", "whole"]);
    await page.hook.does(passes(beat.story));
    await page.closes();
    await page.hook.does(falls);
    expect(page.hook.now().torn).toEqual(["a", "b"]);
    expect(page.hook.now().tearOf("a")).toBe("torn");
    expect(page.hook.now().tearOf("b")).toBe("whole");
    expect(ticketsOf("fair")).toEqual({ live: [] });
    await page.hook.leaves();
  });

  it("waits for the one before it, also when its turn comes in the middle of that", async () => {
    const falls = sheetOpened();
    const taken = [ticket("a", "handed_over"), ticket("b", "handed_over")];
    const after = ["a torn, b whole", "a torn, b tears", "a torn, b torn"];
    /** What is seen from the middle of the first tear to the end of the second. */
    const seen = async (
      { hook, heads }: Awaited<ReturnType<typeof lane>>,
      turns: () => unknown,
    ) => {
      await hook.does(passes(beat.reveal));
      heads.length = 0;
      await turns();
      // In small steps, so everything between the first and the last is drawn as well.
      for (let at = 0; at < 2 * (beat.reveal + beat.story); at += 50) await hook.does(passes(50));
      return [...new Set(heads)];
    };
    // The sheet with the first one is closed while it is torn.
    const open = await lane([ticket("a", "reserved"), ticket("b", "reserved")], "a");
    await open.says(taken);
    const closed = await seen(open, async () => {
      await open.closes();
      await open.hook.does(falls);
    });
    expect(closed).toEqual(["a tears, b whole", ...after]);
    await open.hook.leaves();
    emptyTickets();
    // The next list has the second one as well.
    const page = await lane([ticket("a", "reserved"), ticket("b", "reserved")]);
    await page.says([ticket("a", "handed_over"), ticket("b", "reserved")]);
    expect(await seen(page, () => page.says(taken))).toEqual(["a tears, b whole", ...after]);
  });

  it("is over at once without motion", async () => {
    phone.still = true;
    const { hook, says } = await lane([ticket("a", "reserved")]);
    await says([ticket("a", "handed_over")]);
    expect(hook.now().torn).toEqual(["a"]);
    expect(hook.now().tearOf("a")).toBe("torn");
    await hook.leaves();
  });

  it("does not play again for one that was torn under My QR, which is used at once", async () => {
    const old = [ticket("a", "reserved"), ticket("b", "reserved")];
    const { hook, says, states } = await lane(old);
    await hook.does(screen.covered);
    await hook.does(() => noteTorn(store, "fair", "a"));
    // Back among the rewards, whose list is still the old one.
    await hook.does(screen.shown);
    expect(states()).toEqual(["handed_over", "reserved"]);
    expect(ticketsOf("fair")).toMatchObject({ live: ["b"] });
    await says([ticket("a", "handed_over"), ticket("b", "reserved")]);
    expect(hook.now().torn).toEqual([]);
    expect(hook.now().tearOf("a")).toBe("torn");
    // The other one is still torn when its time comes.
    await says([ticket("a", "handed_over"), ticket("b", "handed_over")]);
    expect(hook.now().torn).toEqual(["b"]);
    await hook.leaves();
  });
});
