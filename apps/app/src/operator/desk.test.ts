import { describe, expect, it } from "vitest";
import {
  CAN_TEXT,
  actionLabel,
  deskInfoOf,
  saleEndKey,
  saleOutcome,
  saleRewardsOf,
  deskStateKey,
  findOf,
  holdOf,
  itemAction,
  lookupOf,
  offerLive,
  refusalOf,
  offerOutcome,
  pickupMinutesLeft,
  type DeskInfo,
  type DeskItem,
} from "#src/operator/desk.ts";

const NOW = Date.parse("2030-01-01T12:00:00Z");
/** A player the desk may serve. */
const FREE = { active: true, hold: null } as const;
const LATER = "2030-01-01T12:01:00Z";
const EARLIER = "2030-01-01T11:59:00Z";

const DESK: DeskInfo = {
  location: null,
  hours: null,
  state: "open",
  confirm: "collect_first",
  timeZone: "Asia/Riyadh",
  sells: false,
};
const ITEM: DeskItem = {
  id: "d1",
  kind: "item",
  name: { ar: "هودي", en: "Hoodie" },
  photo: null,
  reservedUntil: null,
  ready: false,
  offered: false,
  offerUntil: null,
  rank: null,
  questReward: false,
};

describe("deskInfoOf", () => {
  it("reads the desk, its windows and how players confirm", () => {
    expect(
      deskInfoOf({
        location: { ar: "القاعة ب", en: null },
        hours: [{ opensAt: EARLIER, closesAt: LATER }, { opensAt: 1 }],
        state: "finished",
        confirm: "desk_offer",
        timeZone: "Asia/Dubai",
      }),
    ).toEqual({
      location: { ar: "القاعة ب", en: null },
      hours: [{ opensAt: EARLIER, closesAt: LATER }],
      state: "finished",
      confirm: "desk_offer",
      timeZone: "Asia/Dubai",
      sells: false,
    });
  });

  it("sells only when the desk's header says reservation Off and the shop on (T-612)", () => {
    expect(deskInfoOf({ reservation: false, shopOn: true })?.sells).toBe(true);
    expect(deskInfoOf({ reservation: false })?.sells).toBe(true);
    expect(deskInfoOf({ reservation: false, shopOn: false })?.sells).toBe(false);
    expect(deskInfoOf({ reservation: true, shopOn: true })?.sells).toBe(false);
    expect(deskInfoOf({ shopOn: true })?.sells).toBe(false);
  });

  it("reads an unknown state as closed and an unknown mode as collect first", () => {
    expect(deskInfoOf({ location: null, hours: null, state: "maybe", confirm: "?" })).toEqual({
      location: null,
      hours: null,
      state: "closed",
      confirm: "collect_first",
      timeZone: "Asia/Riyadh",
      sells: false,
    });
    expect(deskInfoOf({})).toMatchObject({ state: "closed" });
    expect(deskInfoOf("desk")).toBeUndefined();
    expect(deskInfoOf(null)).toBeUndefined();
  });
});

describe("deskStateKey", () => {
  it("names open with and without hours, closed and finished", () => {
    expect(deskStateKey(DESK)).toBe("operator.desk.alwaysOpen");
    expect(deskStateKey({ ...DESK, hours: [] })).toBe("operator.desk.open");
    expect(deskStateKey({ ...DESK, state: "closed" })).toBe("operator.desk.closed");
    expect(deskStateKey({ ...DESK, state: "finished" })).toBe("operator.desk.finished");
  });
});

const refusedFor = (code: string) => lookupOf({ result: "refused", reason: code });

const readFullName = (fullName: unknown) =>
  lookupOf({ result: "found", player: { username: "a", avatar: "b", fullName }, items: [] });

describe("lookupOf", () => {
  it("reads the full name the desk may see, and none that is blank or not text (T-615)", () => {
    expect(readFullName("Sara Ahmed")).toMatchObject({ player: { fullName: "Sara Ahmed" } });
    for (const odd of [null, "", "  ", 7, undefined]) {
      expect(readFullName(odd), String(odd)).toMatchObject({ player: { fullName: null } });
    }
  });

  it("reads who was scanned and their waiting items, leaving out broken rows", () => {
    expect(
      lookupOf({
        result: "found",
        player: { username: "sara_88", avatar: "fox" },
        active: true,
        hold: "held",
        items: [
          {
            id: "d1",
            kind: "experience",
            name: { ar: null, en: "Lounge" },
            ready: true,
            reservedUntil: LATER,
            rank: 3,
          },
          { kind: "item" },
          {
            id: "d2",
            kind: "voucher",
            name: "x",
            offered: true,
            offerUntil: LATER,
            source: "quest",
          },
        ],
      }),
    ).toEqual({
      kind: "found",
      player: { username: "sara_88", avatar: "fox", fullName: null },
      active: true,
      hold: "held",
      items: [
        {
          id: "d1",
          kind: "experience",
          name: { ar: null, en: "Lounge" },
          photo: null,
          reservedUntil: LATER,
          ready: true,
          offered: false,
          offerUntil: null,
          rank: 3,
          questReward: false,
        },
        {
          id: "d2",
          kind: "item",
          name: { ar: null, en: null },
          photo: null,
          reservedUntil: null,
          ready: false,
          offered: true,
          offerUntil: LATER,
          rank: null,
          questReward: true,
        },
      ],
    });
  });

  it("reads the organizer's photo of a prize, and none from a server that sends none", () => {
    const player = { username: "a", avatar: "b" };
    const read = (more: object) =>
      lookupOf({ result: "found", player, items: [{ id: "d1", kind: "item", ...more }] });
    const photo = { photoUrl: "https://s3.test/cap.jpg", photoExpiresAt: LATER };
    expect(read(photo)).toMatchObject({
      items: [{ photo: { url: "https://s3.test/cap.jpg", until: LATER } }],
    });
    for (const none of [{}, { photoUrl: null, photoExpiresAt: null }, { ...photo, photoUrl: 7 }])
      expect(read(none)).toMatchObject({ items: [{ photo: null }] });
  });

  it("names each refusal, and an unknown one as not a player's code", () => {
    expect(refusedFor("invalid_code")).toEqual({
      kind: "refused",
      reason: "operator.red.invalidCode",
    });
    expect(refusedFor("old_code")).toEqual({ kind: "refused", reason: "operator.red.oldCode" });
    expect(refusedFor("not_in_event")).toEqual({
      kind: "refused",
      reason: "operator.red.notInEvent",
    });
    expect(refusedFor("self_scan")).toEqual({ kind: "refused", reason: "operator.red.selfScan" });
    expect(refusedFor("ability_off")).toEqual({
      kind: "refused",
      reason: "operator.desk.abilityOff",
    });
    expect(refusedFor("new_reason")).toEqual({
      kind: "refused",
      reason: "operator.red.invalidCode",
    });
  });

  it("refuses what is not an answer, reads a missing active flag as not active and an unknown hold as held", () => {
    expect(lookupOf("found")).toBeUndefined();
    expect(lookupOf({ result: "found", items: [] })).toBeUndefined();
    expect(lookupOf({ result: "found", player: { username: "a" } })).toBeUndefined();
    expect(lookupOf({ result: "maybe", player: {}, items: [] })).toBeUndefined();
    expect(
      lookupOf({ result: "found", player: { username: "a", avatar: "b" }, items: [] }),
    ).toEqual({
      kind: "found",
      player: { username: "a", avatar: "b", fullName: null },
      active: false,
      hold: null,
      items: [],
    });
    expect(
      lookupOf({
        result: "found",
        player: { username: "a", avatar: "b" },
        hold: "banned",
        items: [],
      }),
    ).toMatchObject({ hold: "held" });
    expect(
      lookupOf({
        result: "found",
        player: { username: "a", avatar: "b" },
        hold: "paused",
        items: [],
      }),
    ).toMatchObject({ hold: "paused" });
  });
});

describe("findOf (FR-1848)", () => {
  it("reads nobody found as a refusal with its words, and anything else like a scan", () => {
    expect(findOf({ result: "none" })).toEqual({
      kind: "refused",
      reason: "crew.nobody",
    });
    expect(
      findOf({ result: "found", player: { username: "a", avatar: "b" }, active: true, items: [] }),
    ).toMatchObject({
      kind: "found",
      active: true,
    });
    expect(findOf("none")).toBeUndefined();
  });
});

describe("pickupMinutesLeft", () => {
  it("rounds up whole minutes, never below 0, and knows when it cannot tell", () => {
    expect(pickupMinutesLeft({ ...ITEM, reservedUntil: "2030-01-01T12:10:30Z" }, NOW)).toBe(11);
    expect(pickupMinutesLeft({ ...ITEM, reservedUntil: EARLIER }, NOW)).toBe(0);
    expect(pickupMinutesLeft({ ...ITEM, reservedUntil: null }, NOW)).toBeNull();
    expect(pickupMinutesLeft({ ...ITEM, reservedUntil: "soon" }, NOW)).toBeNull();
  });
});

describe("itemAction", () => {
  it("blocks a player who left, holds a held or paused one, and everything while the desk is closed", () => {
    expect(itemAction({ ...ITEM, ready: true }, DESK, { active: true, hold: "held" }, NOW)).toBe(
      "held",
    );
    expect(itemAction({ ...ITEM, ready: true }, DESK, { active: true, hold: "paused" }, NOW)).toBe(
      "paused",
    );
    expect(itemAction({ ...ITEM, ready: true }, DESK, { active: false, hold: null }, NOW)).toBe(
      "blocked",
    );
    expect(itemAction({ ...ITEM, ready: true }, { ...DESK, state: "closed" }, FREE, NOW)).toBe(
      "closed",
    );
    expect(itemAction(ITEM, { ...DESK, state: "finished" }, FREE, NOW)).toBe("closed");
  });

  it("hands over after the player's Collect (collect first)", () => {
    expect(itemAction(ITEM, DESK, FREE, NOW)).toBe("not_ready");
    expect(itemAction({ ...ITEM, ready: true }, DESK, FREE, NOW)).toBe("hand_over");
  });

  it("offers, and waits while this desk's own offer is live (desk offer)", () => {
    const offerDesk: DeskInfo = { ...DESK, confirm: "desk_offer" };
    expect(itemAction(ITEM, offerDesk, FREE, NOW)).toBe("offer");
    expect(itemAction({ ...ITEM, offered: true, offerUntil: LATER }, offerDesk, FREE, NOW)).toBe(
      "waiting",
    );
    expect(itemAction({ ...ITEM, offered: true, offerUntil: EARLIER }, offerDesk, FREE, NOW)).toBe(
      "offer",
    );
    expect(itemAction({ ...ITEM, offered: true, offerUntil: null }, offerDesk, FREE, NOW)).toBe(
      "offer",
    );
    expect(itemAction({ ...ITEM, offered: false, offerUntil: LATER }, offerDesk, FREE, NOW)).toBe(
      "offer",
    );
  });
});

describe("actionLabel", () => {
  it("confirms an experience and hands over an item", () => {
    expect(actionLabel({ ...ITEM, kind: "experience" })).toBe("operator.confirm");
    expect(actionLabel(ITEM)).toBe("operator.desk.handOver");
  });
});

describe("offerOutcome", () => {
  it("knows accepted, waiting, lapsed and ended", () => {
    expect(offerOutcome({ status: "handed_over", offered: false, offerUntil: null }, NOW)).toBe(
      "accepted",
    );
    expect(offerOutcome({ status: "reserved", offered: true, offerUntil: LATER }, NOW)).toBe(
      "waiting",
    );
    expect(offerOutcome({ status: "reserved", offered: true, offerUntil: EARLIER }, NOW)).toBe(
      "lapsed",
    );
    expect(offerOutcome({ status: "reserved", offered: false, offerUntil: LATER }, NOW)).toBe(
      "lapsed",
    );
    expect(offerOutcome({ status: "reserved", offered: true, offerUntil: null }, NOW)).toBe(
      "lapsed",
    );
    expect(offerOutcome({ status: "cancelled", offered: false, offerUntil: null }, NOW)).toBe(
      "ended",
    );
  });
});

describe("saleRewardsOf (T-612)", () => {
  it("reads the rewards the desk can sell, an unknown answer as not open, and leaves bad rows out", () => {
    expect(
      saleRewardsOf({
        result: "found",
        rewards: [
          { id: "r1", kind: "item", name: { en: "Hoodie" }, price: 300, can: "ok" },
          { id: "r2", kind: "experience", name: null, price: 50, can: "limit" },
          { id: "r3", kind: "?", name: {}, price: 5, can: "maybe" },
          { id: "r4", price: "5" },
          { price: 5 },
          "row",
        ],
      }),
    ).toEqual({
      kind: "rewards",
      rewards: [
        { id: "r1", kind: "item", name: { ar: null, en: "Hoodie" }, price: 300, can: "ok" },
        { id: "r2", kind: "experience", name: { ar: null, en: null }, price: 50, can: "limit" },
        { id: "r3", kind: "item", name: { ar: null, en: null }, price: 5, can: "not_open" },
      ],
    });
  });

  it("reads a refused scan as the lookup does, and anything else as not an answer", () => {
    expect(saleRewardsOf({ result: "refused", reason: "old_code" })).toEqual({
      kind: "refused",
      reason: "operator.red.oldCode",
    });
    expect(saleRewardsOf({ result: "refused", reason: "?" })).toEqual({
      kind: "refused",
      reason: "operator.red.invalidCode",
    });
    expect(saleRewardsOf({ result: "found" })).toBeUndefined();
    expect(saleRewardsOf({ result: "maybe", rewards: [] })).toBeUndefined();
    expect(saleRewardsOf("found")).toBeUndefined();
  });

  it("names every reason a reward cannot be offered", () => {
    expect(Object.keys(CAN_TEXT).sort()).toEqual([
      "limit",
      "not_open",
      "sold_out",
      "too_few_points",
    ]);
  });
});

describe("saleOutcome and saleEndKey (T-612)", () => {
  it.each([
    ["accepted", "paid"],
    ["offered", "waiting"],
    ["refused", "refused"],
    ["declined", "declined"],
    ["withdrawn", "withdrawn"],
    ["expired", "lapsed"],
    ["?", "lapsed"],
  ] as const)("reads %s as %s", (status, outcome) => {
    expect(saleOutcome({ status })).toBe(outcome);
  });

  it.each([
    ["paid", null, "operator.desk.salePaid"],
    ["declined", null, "operator.desk.saleDeclined"],
    ["withdrawn", null, "operator.desk.saleWithdrawn"],
    ["lapsed", null, "operator.desk.saleLapsed"],
    ["refused", "sold_out", "operator.desk.can.soldOut"],
    ["refused", "not_enough_balance", "operator.desk.can.tooFewPoints"],
    ["refused", "reward_limit_reached", "operator.desk.can.limit"],
    ["refused", "held", "operator.desk.held"],
    ["refused", "paused", "operator.desk.paused"],
    ["refused", "price_changed", "operator.desk.saleNotPaid"],
    ["refused", null, "operator.desk.saleNotPaid"],
  ] as const)("words %s (%s) as %s", (outcome, reason, key) => {
    expect(saleEndKey(outcome, reason)).toBe(key);
  });
});

describe("the desk's small readers", () => {
  it("holdOf reads none, paused, and anything else as held", () => {
    expect(holdOf(null)).toBeNull();
    expect(holdOf(undefined)).toBeNull();
    expect(holdOf("paused")).toBe("paused");
    expect(holdOf("held")).toBe("held");
    expect(holdOf("banned")).toBe("held");
    expect(holdOf(3)).toBe("held");
  });

  it("refusalOf names the reason, an unknown one reads as an invalid code", () => {
    expect(refusalOf({ reason: "old_code" })).toBe("operator.red.oldCode");
    expect(refusalOf({ reason: "ability_off" })).toBe("operator.desk.abilityOff");
    expect(refusalOf({ reason: "mystery" })).toBe("operator.red.invalidCode");
    expect(refusalOf({})).toBe("operator.red.invalidCode");
  });

  it("offerLive is true only for a made offer whose time is not up", () => {
    expect(offerLive(true, LATER, NOW)).toBe(true);
    expect(offerLive(true, EARLIER, NOW)).toBe(false);
    expect(offerLive(true, null, NOW)).toBe(false);
    expect(offerLive(false, LATER, NOW)).toBe(false);
  });
});
