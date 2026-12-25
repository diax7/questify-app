import { describe, expect, it } from "vitest";
import {
  asksPrizeDesk,
  isEmptyThing,
  itemBody,
  itemProblems,
  itemTyped,
  prizeBody,
  prizeProblems,
  prizeTyped,
  ranksProblem,
  refusedPrize,
  refusedStock,
} from "#src/lib/prize-form.ts";
import type { Prize } from "#src/lib/prizes.ts";
import type { QuestItem } from "#src/lib/quest-items.ts";

const prize = (rankFrom: number, rankTo: number): Prize => ({
  id: `p${rankFrom}`,
  rankFrom,
  rankTo,
  kind: "experience",
  name: { ar: "الفانوس", en: null },
  description: { ar: null, en: "Made of brass" },
});

const ITEM: QuestItem = {
  id: "i1",
  name: { ar: "فنجان", en: "Cup" },
  description: { ar: null, en: null },
  stockTotal: 30,
  unitsOut: 4,
  stockLeft: 26,
  missed: 0,
  quests: [],
  categories: [],
};

const refusal = (code: string, details: object = {}) => ({
  code,
  message: { ar: "", en: "" },
  details,
});

describe("a prize for a place of the ranking", () => {
  it("opens on the first place without a prize, or with the prize as it is", () => {
    expect(prizeTyped(null, [])).toMatchObject({ kind: "item", from: "1", to: "1", nameAr: "" });
    expect(prizeTyped(null, [prize(1, 1), prize(2, 3)])).toMatchObject({ from: "4", to: "4" });
    expect(prizeTyped(prize(2, 3), [])).toEqual({
      kind: "experience",
      from: "2",
      to: "3",
      nameAr: "الفانوس",
      nameEn: "",
      aboutAr: "",
      aboutEn: "Made of brass",
      deskAr: "",
      deskEn: "",
    });
  });

  it.each([
    ["one place", "1", "1", null],
    ["several, in digits of an Arabic keyboard", "٤", "١٠", null],
    ["nothing", "", "1", "wrong"],
    ["no whole number", "1.5", "2", "wrong"],
    ["place 0", "0", "1", "wrong"],
    ["more than 100", "99", "101", "wrong"],
    ["backwards", "5", "4", "wrong"],
    ["the last of another prize", "3", "5", "taken"],
    ["all around another prize", "1", "9", "taken"],
  ] as const)("reads its places: %s", (_name, from, to, wrong) => {
    expect(ranksProblem({ from, to }, [prize(2, 3)].slice(wrong === "taken" ? 0 : 1))).toBe(wrong);
  });

  it("needs a name in one language, and asks for its places only before the event starts", () => {
    const typed = { ...prizeTyped(null, []), from: "0" };
    const before = { others: [], locked: false, asksDesk: false };
    expect(prizeProblems(typed, before)).toEqual(["ranks", "name"]);
    expect(prizeProblems(typed, { ...before, locked: true })).toEqual(["name"]);
    expect(prizeProblems({ ...typed, from: "1", nameEn: "Lantern" }, before)).toEqual([]);
    expect(isEmptyThing(typed, "name")).toBe(true);
    expect(isEmptyThing({ ...typed, nameEn: "Lantern" }, "name")).toBe(false);
    expect(isEmptyThing(typed, "ranks")).toBe(false);
  });

  it("asks where the prize desk stands with the first new item, and needs it in one language then", () => {
    const typed = { ...prizeTyped(null, []), nameEn: "Lantern" };
    expect(asksPrizeDesk(typed, false, false)).toBe(true);
    expect(asksPrizeDesk(typed, false, true)).toBe(false);
    expect(asksPrizeDesk(typed, true, false)).toBe(false);
    expect(asksPrizeDesk({ kind: "experience" }, false, false)).toBe(false);
    const asked = { others: [], locked: false, asksDesk: true };
    expect(prizeProblems(typed, asked)).toEqual(["desk"]);
    expect(prizeProblems({ ...typed, deskAr: "البوابة" }, asked)).toEqual([]);
  });

  it("sends its kind once, and only its texts once the event has started", () => {
    const typed = { ...prizeTyped(prize(2, 3), []), to: "٤" };
    const texts = {
      name: { ar: "الفانوس", en: "" },
      description: { ar: "", en: "Made of brass" },
    };
    expect(prizeBody(typed, { saved: false, locked: false })).toEqual({
      kind: "experience",
      rankFrom: 2,
      rankTo: 4,
      ...texts,
    });
    expect(prizeBody(typed, { saved: true, locked: false })).toEqual({
      rankFrom: 2,
      rankTo: 4,
      ...texts,
    });
    expect(prizeBody(typed, { saved: true, locked: true })).toEqual(texts);
  });

  it("knows which field the server refused", () => {
    expect(refusedPrize(refusal("overlap"))).toBe("ranks");
    expect(refusedPrize(refusal("desk_needed"))).toBe("desk");
    expect(refusedPrize(refusal("invalid_request", { field: "rankTo" }))).toBe("ranks");
    expect(refusedPrize(refusal("invalid_request", { field: "name" }))).toBe("name");
    expect(refusedPrize(refusal("results_final"))).toBeNull();
    expect(refusedPrize(undefined)).toBeNull();
  });
});

describe("a thing a quest gives", () => {
  it("opens with ten of it, or as it is", () => {
    expect(itemTyped(null)).toMatchObject({ nameAr: "", stock: "10" });
    expect(itemTyped(ITEM)).toMatchObject({ nameAr: "فنجان", nameEn: "Cup", stock: "30" });
  });

  it("needs a name and a number that is not below what is out", () => {
    const about = { unitsOut: 4, asksDesk: false };
    expect(itemProblems(itemTyped(null), about)).toEqual(["name"]);
    expect(itemProblems(itemTyped(ITEM), { ...about, asksDesk: true })).toEqual(["desk"]);
    expect(itemProblems({ ...itemTyped(ITEM), stock: "٤" }, about)).toEqual([]);
    for (const stock of ["3", "", "4.5", "100001"]) {
      expect(itemProblems({ ...itemTyped(ITEM), stock }, about)).toEqual(["stock"]);
    }
  });

  it("sends its texts and its number", () => {
    expect(itemBody({ ...itemTyped(ITEM), stock: "1,200" })).toEqual({
      name: { ar: "فنجان", en: "Cup" },
      description: { ar: "", en: "" },
      stockTotal: 1200,
    });
  });

  it("learns from a refusal how many are out by now", () => {
    expect(refusedStock(refusal("stock_below_reserved", { unitsOut: 6 }))).toBe(6);
    expect(refusedStock(refusal("stock_below_reserved"))).toBeNull();
    expect(refusedStock(refusal("item_in_use", { unitsOut: 6 }))).toBeNull();
  });
});
