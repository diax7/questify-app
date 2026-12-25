import { describe, expect, it } from "vitest";
import type { Prize, PrizeSettings } from "#src/lib/prizes.ts";
import type { QuestItem } from "#src/lib/quest-items.ts";
import { drawerOf, eventCodeOf, mayChange, rulesPage } from "#src/lib/winners-page.ts";

const NAME = { ar: null, en: "Lantern" };
const PRIZE: Prize = {
  id: "p1",
  rankFrom: 1,
  rankTo: 1,
  kind: "item",
  name: NAME,
  description: NAME,
};
const ITEM: QuestItem = {
  id: "i1",
  name: NAME,
  description: NAME,
  stockTotal: 5,
  unitsOut: 0,
  stockLeft: 5,
  missed: 0,
  quests: [],
  categories: [],
};

describe("what can still change", () => {
  it("is everything until the event starts", () => {
    for (const status of ["draft", "scheduled"] as const) {
      expect(mayChange(status, null)).toEqual({
        places: true,
        names: true,
        items: true,
        rest: true,
      });
    }
  });

  it("is no longer who wins what once it runs, no new gift once it is over, and no name once the places are final", () => {
    const running = { places: false, names: true, items: true, rest: true };
    const over = { ...running, items: false };
    expect(mayChange("live", "not_ended")).toEqual(running);
    expect(mayChange("ended", "open")).toEqual(over);
    for (const results of ["confirmed", "revealed", null] as const) {
      expect(mayChange("ended", results)).toEqual({ ...over, names: false });
    }
  });

  it("is nothing in an archived event", () => {
    expect(mayChange("archived", "open")).toEqual({
      places: false,
      names: false,
      items: false,
      rest: false,
    });
  });
});

describe("the drawer in the page's address", () => {
  const all = { places: true, names: true, items: true, rest: true, reveal: true, desk: true };
  const none = {
    places: false,
    names: false,
    items: false,
    rest: false,
    reveal: false,
    desk: false,
  };
  const nothing = { prize: null, item: null };
  const opens = (
    editing: string | null,
    found: Partial<Parameters<typeof drawerOf>[1]> = {},
    may = all,
  ) => drawerOf({ editing, adding: false }, { ...nothing, ...found }, may);

  it("is a new prize, a prize, an item, the rules, the reveal or who waits at the desk", () => {
    expect(drawerOf({ editing: null, adding: true }, nothing, all)).toEqual({
      kind: "prize",
      prize: null,
    });
    expect(opens("p1", { prize: PRIZE })).toEqual({ kind: "prize", prize: PRIZE });
    expect(opens("i1", { item: ITEM })).toEqual({ kind: "item", item: ITEM });
    expect(opens("new-item")).toEqual({ kind: "item", item: null });
    expect(opens("rules")).toEqual({ kind: "rules" });
    expect(opens("reveal")).toEqual({ kind: "reveal" });
    expect(opens("desk")).toEqual({ kind: "desk" });
  });

  it("is none when what it names is gone, or cannot change any more", () => {
    expect(opens(null)).toBeNull();
    expect(opens("p1")).toBeNull();
    expect(drawerOf({ editing: null, adding: true }, nothing, none)).toBeNull();
    expect(opens("p1", { prize: PRIZE }, none)).toBeNull();
    expect(opens("i1", { item: ITEM }, none)).toBeNull();
    for (const name of ["new-item", "rules", "reveal", "desk"]) {
      expect(opens(name, {}, none)).toBeNull();
    }
  });
});

describe("the public page of the rules", () => {
  const settings: PrizeSettings = { rankPrizes: true, rules: NAME, prizes: [] };

  it("has the event's code in its address, and is there once something stands on it", () => {
    expect(eventCodeOf({ event: { joinCode: "LANTERN" } })).toBe("LANTERN");
    expect(eventCodeOf({ event: { joinCode: null } })).toBeUndefined();
    expect(eventCodeOf(null)).toBeUndefined();
    expect(rulesPage(settings, "LANTERN", "ar")).toBe("/ar/e/LANTERN/rules");
    expect(rulesPage(settings, undefined, "ar")).toBeNull();
    expect(rulesPage({ ...settings, rules: { ar: null, en: null } }, "LANTERN", "ar")).toBeNull();
  });
});
