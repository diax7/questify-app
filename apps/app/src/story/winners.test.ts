import { DEFAULT_TERMS, MESSAGES, createTranslator, type Language } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { withWords } from "#src/i18n/words.ts";
import { litSaid, throwsPaper, togetherSaid, winnersView } from "#src/story/winners.ts";

const translate = createTranslator(MESSAGES);
const tIn = (language: Language) =>
  withWords((key, params) => translate(key, language, params), DEFAULT_TERMS, language);
const viewIn = (place: number | null, lit: number, language: Language) =>
  winnersView(place, lit, language, tIn(language));

describe("winnersView", () => {
  it("gives the first three their medal, and says it in one heading", () => {
    const of = (language: Language) => [1, 2, 3].map((place) => viewIn(place, 3, language).heading);
    expect(of("en")).toEqual(["You won!", "2nd place", "3rd place"]);
    expect(of("ar")).toEqual(["فزت!", "المركز الثاني", "المركز الثالث"]);
    expect(viewIn(2, 3, "en")).toMatchObject({
      middle: "medal",
      art: "medal-silver",
      number: null,
      said: "2nd place",
    });
  });

  it("shows a place after the third as its number", () => {
    expect(viewIn(7, 3, "ar")).toEqual({
      middle: "number",
      art: null,
      number: "7",
      heading: "المركز النهائي",
      said: "المركز النهائي: 7",
    });
  });

  it("tells somebody without a place how many lanterns they lit, and nothing about a rank", () => {
    expect(viewIn(null, 14, "en")).toEqual({
      middle: "lantern",
      art: null,
      number: null,
      heading: "14 lanterns lit",
      said: "14 lanterns lit",
    });
  });

  it("thanks somebody who lit none", () => {
    expect(viewIn(null, 0, "ar")).toMatchObject({ middle: "nothing", heading: "شكرًا لمشاركتك" });
  });
});

const everybody = (language: Language) => (count: number | null) =>
  togetherSaid(count, language, tIn(language));

describe("togetherSaid", () => {
  it("counts everybody's lanterns as each language does", () => {
    expect([2, 1240].map(everybody("en"))).toEqual([
      "Together: 2 lanterns lit",
      "Together: 1,240 lanterns lit",
    ]);
    expect([2, 10, 11, 100, 1240].map(everybody("ar"))).toEqual([
      "أشعلتم معًا فانوسين",
      "أشعلتم معًا 10 فوانيس",
      "أشعلتم معًا 11 فانوسًا",
      "أشعلتم معًا 100 فانوس",
      "أشعلتم معًا 1,240 فانوسًا",
    ]);
  });

  it("says nothing without the number, as from an older server, nor where nobody was together", () => {
    expect([null, 0, 1].map(everybody("en"))).toEqual([null, null, null]);
  });
});

const said = (language: Language) => (count: number) => litSaid(count, language, tIn(language));

describe("litSaid", () => {
  it("counts lanterns as each language does", () => {
    expect([1, 2, 14].map(said("en"))).toEqual([
      "1 lantern lit",
      "2 lanterns lit",
      "14 lanterns lit",
    ]);
    expect([1, 2, 3, 10, 11, 14, 99, 100, 102, 103, 111].map(said("ar"))).toEqual([
      "أشعلت فانوسًا واحدًا",
      "أشعلت فانوسين",
      "أشعلت 3 فوانيس",
      "أشعلت 10 فوانيس",
      "أشعلت 11 فانوسًا",
      "أشعلت 14 فانوسًا",
      "أشعلت 99 فانوسًا",
      "أشعلت 100 فانوس",
      "أشعلت 102 فانوس",
      "أشعلت 103 فوانيس",
      "أشعلت 111 فانوسًا",
    ]);
  });
});

describe("throwsPaper", () => {
  it("is for the first three, for everybody in a festive event, and for nobody in a calm one", () => {
    expect([1, 3, 4, null].map((place) => throwsPaper("classic", place))).toEqual([
      true,
      true,
      false,
      false,
    ]);
    expect([1, null].map((place) => throwsPaper("festive", place))).toEqual([true, true]);
    expect([1, null].map((place) => throwsPaper("calm", place))).toEqual([false, false]);
  });
});
