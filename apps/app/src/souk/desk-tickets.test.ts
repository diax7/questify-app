import { DEFAULT_TERMS } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { readShop, type DeskItemNow, type ShopView } from "#src/event/shop-api.ts";
import { readyUntil, withEnd, withHeld, type Held } from "#src/souk/desk-tickets.ts";
import { drawingOf, picturedAtDesk, picturedOf } from "#src/souk/pictured.ts";

const PIN = { en: "Lantern pin", ar: "دبوس فانوس" };
const pass = (id: string, state: DeskItemNow["state"] = "collecting"): Held => ({
  from: "pass",
  item: {
    id,
    eventId: "fair",
    kind: "item",
    name: PIN,
    state,
    until: null,
  },
});
const sale = (id: string): Held => ({
  from: "sale",
  item: {
    id,
    eventId: "fair",
    rewardId: "pin",
    kind: "item",
    name: PIN,
    price: 40,
    balanceAfter: 60,
    until: "2030-01-01T10:02:00Z",
    desk: null,
    rules: null,
    justBought: false,
    currency: DEFAULT_TERMS.currency,
  },
});
const statesOf = (tickets: ReturnType<typeof withHeld>) =>
  tickets.map(({ item, state }) => [item.id, state]);

describe("the tickets under My QR", () => {
  it("lie in the order the desk took them up, and keep their place when one changes", () => {
    const one = withHeld([], [pass("a")]);
    const two = withHeld(one, [sale("s"), pass("a", "offered")]);
    expect(statesOf(two)).toEqual([
      ["a", "here"],
      ["s", "here"],
    ]);
    expect(two[0]?.from === "pass" && two[0].item.state).toBe("offered");
  });

  it("wait for the server's word when the desk no longer lists them (PE-36)", () => {
    const left = withHeld(withHeld([], [pass("a"), pass("b")]), [pass("b")]);
    expect(statesOf(left)).toEqual([
      ["a", "left"],
      ["b", "here"],
    ]);
    expect(statesOf(withEnd(left, "a", true))).toEqual([
      ["a", "taken"],
      ["b", "here"],
    ]);
    // It only waits again: nothing is torn, and it goes.
    expect(statesOf(withEnd(left, "a", false))).toEqual([["b", "here"]]);
  });

  it("stay torn, also when an older answer still lists them", () => {
    const torn = withEnd(withHeld([], [pass("a")]), "a", true);
    expect(statesOf(withHeld(torn, [pass("a")]))).toEqual([["a", "taken"]]);
    expect(statesOf(withHeld(torn, []))).toEqual([["a", "taken"]]);
  });

  it("are there again when the desk takes one up once more", () => {
    const left = withHeld(withHeld([], [pass("a")]), []);
    expect(statesOf(withHeld(left, [pass("a")]))).toEqual([["a", "here"]]);
  });
});

/** What the desk has ready, or holds out, with an end. */
const until = (id: string, time: string, state: DeskItemNow["state"] = "collecting"): Held => {
  const held = pass(id, state);
  return held.from === "pass" ? { ...held, item: { ...held.item, until: time } } : held;
};

describe("the time that stands with the code", () => {
  it("is that of what lies ready, the first of them to run out", () => {
    const both = [until("a", "2030-01-01T10:05:00Z"), until("b", "2030-01-01T10:03:00Z")];
    expect(readyUntil(withHeld([], both))).toBe("2030-01-01T10:03:00Z");
    // The desk no longer lists the second.
    expect(readyUntil(withHeld(withHeld([], both), [both[0]!]))).toBe("2030-01-01T10:05:00Z");
  });

  it("is not that of a question the desk asks, nor of something without an end", () => {
    const asks = until("a", "2030-01-01T10:01:00Z", "offered");
    expect(readyUntil(withHeld([], [asks, sale("s"), pass("b")]))).toBeNull();
  });
});

/** A shop with two pins of one name, a scarf from the merch shelf, and a ticket for the scarf. */
const shop = (rewards: readonly object[], redemptions: readonly object[] = []): ShopView =>
  readShop({
    shop: { state: "open", pickupMinutes: 60, desk: { state: "open" } },
    balance: 100,
    rewards: rewards.map((reward) => ({ price: 40, stockLeft: 3, ...reward })),
    redemptions,
  })!;
const SCARF = {
  id: "scarf",
  kind: "item",
  name: { en: "Scarf", ar: "وشاح" },
  section: "merch",
  image: "photo-scarf",
};

describe("the picture of a prize", () => {
  it("is the same on its ticket as on its shelf (C-03)", () => {
    const view = shop(
      [SCARF],
      [
        {
          id: "mine",
          rewardId: "scarf",
          kind: "item",
          name: SCARF.name,
          image: "photo-scarf",
          price: 40,
          status: "reserved",
        },
      ],
    );
    const shown = picturedOf(view.redemptions[0]!, view);
    expect(shown).toMatchObject({ section: "merch", image: "photo-scarf" });
    expect(drawingOf(shown)).toBe(drawingOf(view.rewards[0]!));
    expect(drawingOf(shown)).toBe("reward-merch");
    expect(picturedAtDesk({ ...pass("mine") }, view)).toMatchObject({ image: "photo-scarf" });
  });

  it("is that of the prize the desk sells, also beside another one of the same name", () => {
    const pin = { id: "pin", kind: "item", name: PIN, image: "photo-pin" };
    const other = { ...pin, id: "other", image: "photo-other" };
    expect(picturedAtDesk(sale("s"), shop([other, pin]))).toMatchObject({ image: "photo-pin" });
    expect(picturedAtDesk(sale("s"), shop([other]))).toMatchObject({ name: PIN, image: null });
  });

  it("waits for its event's shop, and is drawn when that cannot be read", () => {
    expect(picturedAtDesk(pass("a"), undefined).image).toBeUndefined();
    expect(picturedAtDesk(pass("a"), null).image).toBeNull();
    const nowhere = pass("a");
    const unknown = { ...nowhere, item: { ...nowhere.item, eventId: null } } as Held;
    expect(picturedAtDesk(unknown, undefined).image).toBeNull();
  });
});
