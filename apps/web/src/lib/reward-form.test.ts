import { describe, expect, it } from "vitest";
import {
  asksDesk,
  codesAdded,
  codesOf,
  countedRewards,
  draftOf,
  isBlank,
  madeRewardId,
  numberTyped,
  refusedReward,
  stockChange,
  stockFits,
  typedOf,
  typedProblems,
  type RewardAbout,
  type RewardTyped,
} from "#src/lib/reward-form.ts";
import { createRewardBody, type RewardView } from "#src/lib/rewards.ts";

const PIN: RewardView = {
  id: "r1",
  kind: "item",
  name: { ar: "دبوس", en: null },
  description: { ar: null, en: null },
  price: 1500,
  stock: 60,
  unitsOut: 5,
  stockLeft: 55,
  perPlayerLimit: 2,
  opensAt: "2030-01-01T07:00:00.000Z",
  closesAt: null,
  section: "merch",
  tags: { new: true, limited: false },
  lowCodes: false,
  image: null,
};

const NEW: RewardAbout = { unitsOut: 0, saved: false, deskSet: true };
const blank = typedOf(null, "Asia/Riyadh");
const typed = (change: Partial<RewardTyped>): RewardTyped => ({
  ...blank,
  nameEn: "Pin",
  ...change,
});

describe("the reward form as it is typed", () => {
  it("opens with the reward, on the event's clock", () => {
    expect(typedOf(PIN, "Asia/Riyadh")).toMatchObject({
      nameAr: "دبوس",
      nameEn: "",
      price: "1500",
      stock: "60",
      perPlayerLimit: "2",
      opensAt: "2030-01-01T10:00",
      codes: "",
    });
  });

  it("takes the digits of any keyboard, and commas", () => {
    expect(numberTyped("1,500")).toBe(1500);
    expect(numberTyped("١٥٠٠")).toBe(1500);
    expect(numberTyped(" 40 ")).toBe(40);
    expect(numberTyped("")).toBeNaN();
    expect(numberTyped("ten")).toBeNaN();
    expect(draftOf(typed({ price: "٤٠", stock: "1,000", perPlayerLimit: "٢" }))).toMatchObject({
      price: 40,
      stock: 1000,
      perPlayerLimit: "2",
    });
  });

  it("sends only what the API knows", () => {
    const body = createRewardBody(draftOf(typed({ codes: "A", deskEn: "Gate" })));
    expect(Object.keys(body)).not.toEqual(expect.arrayContaining(["codes", "deskEn"]));
  });
});

describe("what is wrong with it", () => {
  it("names every field at once", () => {
    expect(
      typedProblems(typed({ nameEn: " ", price: "", stock: "x", perPlayerLimit: "101" }), NEW),
    ).toEqual(["name", "price", "stock", "perPlayerLimit"]);
    expect(typedProblems(typed({}), NEW)).toEqual([]);
  });

  it("asks for the desk's place with the first item, in one language at least", () => {
    const first = { ...NEW, deskSet: false };
    expect(typedProblems(typed({}), first)).toEqual(["desk"]);
    expect(typedProblems(typed({ deskAr: "عند البوابة" }), first)).toEqual([]);
    expect(typedProblems(typed({ kind: "experience" }), first)).toEqual([]);
    expect(asksDesk(typed({}), { ...first, saved: true })).toBe(false);
  });

  it("reads the codes of a digital reward only, and none is fine", () => {
    expect(codesOf({ kind: "digital", codes: "A\n\nB" })).toEqual({ codes: ["A", "B"] });
    expect(codesOf({ kind: "digital", codes: " \n" })).toEqual({ codes: [] });
    expect(codesOf({ kind: "item", codes: "A" })).toEqual({ codes: [] });
    expect(typedProblems(typed({ kind: "digital", codes: "x".repeat(201) }), NEW)).toEqual([
      "codes",
    ]);
  });

  it("does not count a digital reward's number, which its codes give", () => {
    expect(typedProblems(typed({ kind: "digital", stock: "" }), NEW)).toEqual([]);
  });

  it("knows a field that stands empty from one that is wrong", () => {
    expect(isBlank(typed({ nameEn: "", nameAr: " " }), "name")).toBe(true);
    expect(isBlank(typed({ price: "" }), "price")).toBe(true);
    expect(isBlank(typed({ price: "0" }), "price")).toBe(false);
    expect(isBlank(typed({}), "desk")).toBe(true);
    expect(isBlank(typed({ image: "i1" }), "image")).toBe(false);
  });
});

describe("what the server says to it", () => {
  it("is said under the field it is about", () => {
    expect(refusedReward({ code: "stock_below_reserved", details: { unitsOut: 7 } })).toEqual({
      field: "stock",
      unitsOut: 7,
    });
    expect(refusedReward({ code: "image_unknown", details: { field: "image" } })).toEqual({
      field: "image",
    });
    expect(refusedReward({ code: "invalid_reward", details: { field: "price" } })).toEqual({
      field: "price",
    });
    expect(refusedReward({ code: "invalid_reward", details: { field: "opensAt" } })).toEqual({
      field: "opensAt",
    });
    expect(refusedReward({ code: "rate_limited" })).toBeUndefined();
    expect(refusedReward(undefined)).toBeUndefined();
  });

  it("tells the new reward's id, and what became of the codes", () => {
    expect(madeRewardId({ reward: { id: "r9" } })).toBe("r9");
    expect(madeRewardId({})).toBeNull();
    expect(codesAdded({ added: 28, duplicates: 2 })).toEqual({ added: 28, duplicates: 2 });
    expect(codesAdded(null)).toEqual({ added: 0, duplicates: 0 });
  });
});

const line = (text: string | undefined) => ({ reward: PIN, typed: text });

describe("the stock table", () => {
  it("holds the rewards that are counted by hand", () => {
    expect(countedRewards([PIN, { ...PIN, id: "r2", kind: "digital" }])).toEqual([PIN]);
  });

  it("takes no number under what is out already", () => {
    expect([undefined, "5", "60", "100000", "٥"].map((text) => stockFits(line(text)))).toEqual([
      true,
      true,
      true,
      true,
      true,
    ]);
    expect(["4", "", "1.5", "100001", "-1"].map((text) => stockFits(line(text)))).toEqual([
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  it("sends only what changed", () => {
    expect(stockChange(line(undefined))).toBeUndefined();
    expect(stockChange(line("60"))).toBeUndefined();
    expect(stockChange(line("80"))).toBe(80);
  });
});
