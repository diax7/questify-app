import { describe, expect, it } from "vitest";
import {
  closingAt,
  deskOpening,
  eventWindows,
  needsDesk,
  pickupChoices,
  pickupText,
  readShelf,
  shelfParts,
  standingIn,
  standingOf,
  takenByReward,
} from "#src/lib/reward-shelf.ts";
import { deskProblem, type RewardView } from "#src/lib/rewards.ts";

const reward = (change: Partial<RewardView>): RewardView => ({
  id: "r1",
  kind: "item",
  name: { ar: null, en: "Pin" },
  description: { ar: null, en: null },
  price: 40,
  stock: 60,
  unitsOut: 5,
  stockLeft: 55,
  perPlayerLimit: null,
  opensAt: null,
  closesAt: null,
  section: null,
  tags: { new: false, limited: false },
  lowCodes: false,
  image: null,
  ...change,
});

describe("how a reward's stock stands", () => {
  it.each([
    ["enough", { stock: 60, stockLeft: 55 }, "fine"],
    ["a tenth of it left", { stock: 60, stockLeft: 6 }, "low"],
    ["one more than a tenth", { stock: 60, stockLeft: 7 }, "fine"],
    ["the last one of a few", { stock: 5, stockLeft: 1 }, "low"],
    ["all taken", { stock: 5, stockLeft: 0 }, "out"],
    ["never given any", { stock: 0, stockLeft: 0 }, "none"],
    [
      "codes the server calls low",
      { kind: "digital", stock: 30, stockLeft: 5, lowCodes: true },
      "low",
    ],
    [
      "a digital one without codes",
      { kind: "digital", stock: 0, stockLeft: 0, lowCodes: true },
      "none",
    ],
  ] as const)("%s", (_what, change, standing) => {
    expect(standingOf(reward(change))).toBe(standing);
  });

  it("matters while the shop is open; before that only one with no stock at all does, and after it none", () => {
    const shelf = [
      reward({ stock: 0, stockLeft: 0 }),
      reward({ stock: 5, stockLeft: 0 }),
      reward({ stock: 1, stockLeft: 1 }),
      reward({}),
    ];
    const stands = (state: Parameters<typeof standingIn>[0]) =>
      shelf.map((one) => standingIn(state, one));
    expect(stands("open")).toEqual(["none", "out", "low", "fine"]);
    expect(stands("not_open")).toEqual(["none", "fine", "fine", "fine"]);
    expect(stands("closed")).toEqual(["fine", "fine", "fine", "fine"]);
  });
});

const ids = (rewards: readonly RewardView[]) => rewards.map(({ id }) => id);

describe("the two parts of the shelf", () => {
  const pin = reward({ id: "pin" });
  const camp = reward({ id: "camp", stock: 1, stockLeft: 1 });
  const codes = reward({ id: "codes", kind: "digital", stock: 0, stockLeft: 0 });
  const scarf = reward({ id: "scarf", stock: 3, stockLeft: 0 });
  const shelf = [pin, camp, codes, scarf];

  it("are what runs out, the emptiest first, and the others in the order players see them", () => {
    const { short, others } = shelfParts("open", shelf);
    expect(ids(short)).toEqual(["scarf", "camp"]);
    expect(ids(others)).toEqual(["pin", "codes"]);
  });

  it("are one while nothing is sold", () => {
    for (const state of ["not_open", "closed"] as const) {
      const { short, others } = shelfParts(state, shelf);
      expect(short).toEqual([]);
      expect(ids(others)).toEqual(["pin", "camp", "codes", "scarf"]);
    }
  });
});

describe("what became of the pieces players took", () => {
  it("is told by reward: still reserved, or collected", () => {
    const scarf = {
      id: "scarf",
      name: { ar: null, en: "Scarf" },
      price: 120,
      redeemed: 3,
      unclaimed: 1,
      stockLeft: 0,
      removed: false,
    };
    const economy = { earned: 0, spent: 360, unclaimed: 1, rewards: [scarf] };
    expect(takenByReward(economy).get("scarf")).toEqual({ reserved: 1, collected: 2 });
    expect(takenByReward(economy).get("pin")).toBeUndefined();
    expect(takenByReward(undefined).size).toBe(0);
  });
});

describe("the prize desk", () => {
  const hours = [
    { opensAt: "2030-01-01T13:00:00Z", closesAt: "2030-01-01T20:00:00Z" },
    { opensAt: "2030-01-02T13:00:00Z", closesAt: "2030-01-02T20:00:00Z" },
  ];
  const at = (iso: string) => deskOpening({ hours }, Date.parse(iso));

  it("is open the whole time without hours", () => {
    expect(deskOpening({ hours: null }, 0)).toEqual({ kind: "always" });
  });

  it("opens, is open until its time, opens again and ends", () => {
    expect(at("2030-01-01T12:59:59Z")).toEqual({ kind: "later", at: new Date(hours[0]!.opensAt) });
    expect(at("2030-01-01T13:00:00Z")).toEqual({ kind: "open", at: new Date(hours[0]!.closesAt) });
    expect(at("2030-01-01T20:00:00Z")).toEqual({ kind: "later", at: new Date(hours[1]!.opensAt) });
    expect(at("2030-01-02T20:00:00Z")).toEqual({ kind: "over" });
  });

  it("needs a place once an item is on the shelf", () => {
    expect(needsDesk([reward({ kind: "digital" }), reward({ kind: "experience" })])).toBe(false);
    expect(needsDesk([reward({ kind: "digital" }), reward({})])).toBe(true);
  });
});

const from = (startsAt: string, endsAt: string) =>
  eventWindows({ startsAt, endsAt }, "Asia/Riyadh");

const valid = (windows: ReturnType<typeof from>) =>
  deskProblem({
    locationAr: "",
    locationEn: "",
    lat: "",
    lng: "",
    hoursOn: true,
    windows,
    confirm: "collect_first",
  });

describe("the hours a desk starts from", () => {
  it("are the event's own, one for each of its days", () => {
    expect(from("2030-12-23T13:00:00Z", "2030-12-25T20:30:00Z")).toEqual([
      { opensAt: "2030-12-23T16:00", closesAt: "2030-12-23T23:30" },
      { opensAt: "2030-12-24T16:00", closesAt: "2030-12-24T23:30" },
      { opensAt: "2030-12-25T16:00", closesAt: "2030-12-25T23:30" },
    ]);
  });

  it("go past midnight with an evening that does", () => {
    expect(from("2030-12-31T15:00:00Z", "2031-01-01T22:00:00Z")).toEqual([
      { opensAt: "2030-12-31T18:00", closesAt: "2031-01-01T01:00" },
      { opensAt: "2031-01-01T18:00", closesAt: "2031-01-02T01:00" },
    ]);
  });

  it.each([
    ["one morning", "2030-05-01T06:00:00Z", "2030-05-01T09:00:00Z", 1],
    ["round the clock", "2030-05-01T21:00:00Z", "2030-05-03T21:00:00Z", 2],
    ["longer than the API takes", "2030-05-01T06:00:00Z", "2030-06-20T09:00:00Z", 14],
  ])("can be saved as they are: %s", (_what, startsAt, endsAt, count) => {
    const windows = from(startsAt, endsAt);
    expect(windows).toHaveLength(count);
    expect(valid(windows)).toBeUndefined();
  });
});

describe("the rest of the shelf", () => {
  it("offers the usual pickup times and the saved one among them", () => {
    expect(pickupChoices(60)).not.toContain(90);
    expect(pickupChoices(90).slice(0, 4)).toEqual([15, 30, 60, 90]);
    expect(pickupChoices(1440).filter((one) => one === 1440)).toHaveLength(1);
  });

  it.each([
    [15, "15 minutes", "15 دقيقة"],
    [60, "1 hour", "ساعة"],
    [90, "90 minutes", "90 دقيقة"],
    [120, "2 hours", "ساعتان"],
    [1440, "1 day", "يوم"],
    [4320, "3 days", "3 أيام"],
  ])("writes %i minutes in the largest unit that holds them whole", (minutes, en, ar) => {
    expect(pickupText(minutes, "en")).toBe(en);
    expect(pickupText(minutes, "ar")).toBe(ar);
  });

  it("closes that many whole days after the end, and at no moment for what is not a number of days", () => {
    const end = "2030-01-01T20:00:00Z";
    expect(closingAt(end, 0)).toEqual(new Date(end));
    expect(closingAt(end, 3)).toEqual(new Date("2030-01-04T20:00:00Z"));
    expect(closingAt(end, Number.NaN)).toBeNull();
    expect(closingAt(end, 1.5)).toBeNull();
    expect(closingAt(end, -1)).toBeNull();
  });

  it("reads the API's answer, and nothing else", () => {
    expect(readShelf({ shop: {}, rewards: [] })).toEqual({ shop: {}, rewards: [] });
    expect(readShelf({ shop: {} })).toBeUndefined();
    expect(readShelf(null)).toBeUndefined();
  });
});
