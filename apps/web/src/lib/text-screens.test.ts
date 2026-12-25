import { MESSAGES, matrixRow, type MessageKey } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { PLACES, placeOf, textsWith } from "#src/lib/console-texts.ts";
import { translatorFor } from "#src/lib/language.ts";
import { SCREENS, byName, nameOf, partsOf, screenOf } from "#src/lib/text-screens.ts";

const all = textsWith([]).rows;
const rowsOf = (keys: readonly string[]) => keys.map((key) => matrixRow(MESSAGES, key));
const inPlace = (place: string) => all.filter((row) => placeOf(row) === place);

describe("the screens a text can stand on", () => {
  it("have a name in both languages, with nothing left to fill in", () => {
    const names = Object.values(SCREENS).flatMap((screens) => Object.keys(screens));
    expect(names.length).toBeGreaterThan(60);
    for (const language of ["ar", "en"] as const) {
      const t = translatorFor(language);
      expect(names.map((key) => t(key as MessageKey)).filter((name) => /[{}]/.test(name))).toEqual(
        [],
      );
    }
  });

  it("have a name of their own in their place", () => {
    for (const place of PLACES) {
      for (const language of ["ar", "en"] as const) {
        const t = translatorFor(language);
        const names = Object.keys(SCREENS[place]).map((key) => t(key as MessageKey));
        expect(names.filter((name, at) => names.indexOf(name) !== at)).toEqual([]);
      }
    }
  });

  it("each hold a text for every beginning they are given", () => {
    const empty = PLACES.flatMap((place) => {
      const keys = inPlace(place).map(({ key }) => key);
      return Object.entries(SCREENS[place]).flatMap(([screen, starts]) =>
        starts.filter(
          (start) => !keys.some((key) => key.startsWith(start) && screenOf(place, key) === screen),
        ),
      );
    });
    expect(empty).toEqual([]);
  });

  it("are told by the longest beginning: a quiz is not the list of quests", () => {
    expect(screenOf("app", "play.loadFailed")).toBe("nav.quests");
    expect(screenOf("app", "play.quiz.next")).toBe("quests.type.quiz");
    expect(screenOf("app", "me.signIn")).toBe("signIn.start");
    expect(screenOf("app", "me.signInSection")).toBe("account.title");
    expect(screenOf("app", "common.retry")).toBeNull();
    expect(screenOf("dashboard", "home.title")).toBeNull();
  });
});

describe("the texts by screen", () => {
  it("hold every text of a place once", () => {
    for (const place of PLACES) {
      const rows = inPlace(place);
      const parts = partsOf(place, rows);
      expect(parts.reduce((sum, part) => sum + part.rows.length, 0)).toBe(rows.length);
      expect(new Set(parts.map(({ id }) => id)).size).toBe(parts.length);
    }
  });

  it("stand in the order of the first text of each, as a search left them", () => {
    const parts = partsOf("app", rowsOf(["common.retry", "about.title", "common.close"]));
    expect(parts.map(({ id, rows }) => [id, rows.length])).toEqual([
      ["common", 2],
      ["about.title", 1],
    ]);
  });

  it("stand in the order of their names on a page of either language, the rest behind them", () => {
    for (const language of ["ar", "en"] as const) {
      const t = translatorFor(language);
      const parts = byName(language, t, partsOf("app", inPlace("app")));
      const named = parts.filter(({ screen }) => screen !== null).map((part) => nameOf(t, part));
      expect(named).toEqual(named.toSorted(new Intl.Collator(language).compare));
      expect(parts.slice(named.length).every(({ screen }) => screen === null)).toBe(true);
    }
  });
});
