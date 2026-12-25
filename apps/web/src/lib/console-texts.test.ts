import { APP_MESSAGES, MESSAGES, matrixRow, type MatrixRow } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  EVENT_AREAS,
  OPERATOR_AREAS,
  PLACES,
  elsewhere,
  isByKey,
  listingOf,
  placeOf,
  searched,
  textsWith,
} from "#src/lib/console-texts.ts";
import { barOf } from "#src/lib/console-translations.ts";

type Stored = Readonly<{ ar?: string; en?: string }>;

const rowOf = (key: string, stored?: Stored): MatrixRow =>
  matrixRow(
    MESSAGES,
    key,
    stored === undefined ? undefined : { key, ar: stored.ar ?? null, en: stored.en ?? null },
  );
const keysOf = (rows: readonly MatrixRow[]): readonly string[] => rows.map(({ key }) => key);

const all = textsWith([]);

/** The areas of the texts that show in one place. */
const areasIn = (place: string): ReadonlySet<string> =>
  new Set(all.rows.filter((row) => placeOf(row) === place).map(({ area }) => area));

describe("where a text shows", () => {
  it("is the app or its operator mode for what the app draws, whatever page has it too", () => {
    const places = ["common.retry", "nav.home", "operator.claimTitle", "shift.title"]
      .filter((key) => Object.hasOwn(APP_MESSAGES, key))
      .map((key) => placeOf(rowOf(key)));
    expect(new Set(places)).toEqual(new Set(["app", "operator"]));
    expect(placeOf(rowOf("common.retry"))).toBe("app");
    expect(placeOf(rowOf("operator.claimTitle"))).toBe("operator");
  });

  it("is an event's page or the dashboard for the rest", () => {
    expect(placeOf(rowOf("studio.save.save"))).toBe("dashboard");
    expect(placeOf(rowOf("wizard.join.title"))).toBe("dashboard");
    // In the app's own list, and on none of its screens.
    const live = Object.keys(APP_MESSAGES).filter((key) => key.startsWith("liveOps."));
    expect(new Set(live.map((key) => placeOf(rowOf(key))))).toEqual(new Set(["dashboard"]));
  });

  it("names areas that exist", () => {
    expect(areasIn("operator")).toEqual(OPERATOR_AREAS);
    expect(areasIn("event")).toEqual(EVENT_AREAS);
  });

  it("is where a change is seen: what can be changed is the app's or the guided setup's", () => {
    const open = all.rows.filter((row) => barOf(row.key) === null);
    const outside = open.filter((row) => !["app", "operator"].includes(placeOf(row)));
    expect(open.length).toBeGreaterThan(1000);
    expect(new Set(outside.map(({ area }) => area))).toEqual(new Set(["setup", "wizard"]));
  });
});

describe("the search", () => {
  const rows = ["common.back", "common.retry", "common.save", "nav.home"].map((key) => rowOf(key));

  it("finds a text by its key, its English and its Arabic", () => {
    expect(keysOf(searched(rows, "nav.home"))).toEqual(["nav.home"]);
    expect(keysOf(searched(rows, "TRY again"))).toEqual(["common.retry"]);
    expect(keysOf(searched(rows, "المحاولة"))).toEqual(["common.retry"]);
    expect(searched(rows, "nobody wrote this")).toEqual([]);
  });

  it("leaves the list as it is while nothing is typed", () => {
    expect(searched(rows, "  ")).toBe(rows);
  });

  it("finds a changed text by its own words and by the shipped ones", () => {
    const changed = rowOf("common.retry", { en: "Once more" });
    expect(keysOf(searched([changed], "once more"))).toEqual(["common.retry"]);
    expect(keysOf(searched([changed], "try again"))).toEqual(["common.retry"]);
  });

  it("puts the text itself first, then what starts with it, then what holds it", () => {
    const first = searched(all.rows, MESSAGES["common.retry"].en).slice(0, 40);
    const near = first.map(({ shipped }) => {
      const text = shipped.en.toLowerCase();
      return text === "try again" ? 0 : text.startsWith("try again") ? 1 : 2;
    });
    expect(near[0]).toBe(0);
    expect(near).toEqual(near.toSorted());
  });
});

describe("what a search found a text by", () => {
  const row = rowOf("common.retry", { en: "Once more" });

  it("is its key when a word is in none of its wordings", () => {
    expect(isByKey(row, ["common.retry"])).toBe(true);
    expect(isByKey(row, ["once", "common"])).toBe(true);
  });

  it("is what it says otherwise, as it was shipped too, and nothing without a search", () => {
    expect(isByKey(row, ["once"])).toBe(false);
    expect(isByKey(row, ["try", "again"])).toBe(false);
    expect(isByKey(row, [])).toBe(false);
  });
});

describe("the list", () => {
  const changed = [rowOf("common.retry", { en: "Once more" }), rowOf("operator.claimTitle")];

  it("holds every text once, with what an admin changed laid over it", () => {
    const texts = textsWith(changed);
    expect(texts.rows).toHaveLength(Object.keys(MESSAGES).length);
    expect(texts.rows.find(({ key }) => key === "common.retry")?.stored.en).toBe("Once more");
    const places = listingOf(texts, { place: "app", show: "all", query: "" }).places;
    expect(PLACES.reduce((sum, place) => sum + places[place], 0)).toBe(texts.rows.length);
  });

  it("leaves out a stored text the product no longer has", () => {
    const old = { ...rowOf("common.retry", { en: "Once more" }), key: "gone.long.ago" };
    expect(keysOf(textsWith([old]).rows)).toEqual(keysOf(all.rows));
  });

  it("shows what was changed, and counts it in every place", () => {
    const list = listingOf(textsWith(changed), { place: "app", show: "changed", query: "" });
    expect(keysOf(list.rows)).toEqual(["common.retry"]);
    expect(list.places).toEqual({ app: 1, operator: 0, event: 0, dashboard: 0 });
    expect(list.shows.changed).toBe(1);
  });

  it("shows what stands in one language only, until the other one is written", () => {
    const [lacking] = [...all.oneLanguage];
    expect(lacking).toBeDefined();
    const both = { ar: "نص", en: "Text" };
    const filled = textsWith([rowOf(lacking ?? "", both)]);
    expect(filled.oneLanguage.size).toBe(all.oneLanguage.size - 1);
  });

  it("counts a filter without the search, and a place with it", () => {
    const list = listingOf(textsWith(changed), { place: "app", show: "all", query: "nav.home" });
    expect(keysOf(list.rows)).toEqual(["nav.home"]);
    expect(list.places.app).toBe(1);
    expect(list.shows.changed).toBe(1);
  });

  it("shows everything for a filter it does not know", () => {
    const list = listingOf(all, { place: "app", show: "missingAr", query: "" });
    expect(list.rows).toHaveLength(list.places.app);
    expect(list.rows.length).toBeGreaterThan(1000);
  });
});

describe("a place that has none of it", () => {
  it("leads to the one with the most, or nowhere", () => {
    expect(elsewhere({ app: 0, operator: 2, event: 5, dashboard: 5 })).toBe("event");
    expect(elsewhere({ app: 0, operator: 0, event: 0, dashboard: 0 })).toBeNull();
  });
});
