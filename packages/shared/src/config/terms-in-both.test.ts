import { describe, expect, it } from "vitest";
import { DEFAULT_TERMS } from "./terms";
import { termsAsWritten, termsInBoth } from "./terms-in-both";
import { validateEventTerms } from "./terms-input";

const AR = { one: "جوهرة", many: "جواهر" };
const EN = { one: "gem", many: "gems" };
const NONE = { one: "", many: " " };

describe("an event's words in both languages", () => {
  it("hold the other language's words, form for form, where one is not written", () => {
    expect(termsInBoth({ quest: { ar: AR }, player: { ar: NONE, en: EN } })).toEqual({
      quest: { ar: AR, en: AR },
      player: { ar: EN, en: EN },
    });
    expect(
      termsInBoth({ quest: { ar: { ...AR, many: "" }, en: { one: "", many: "gems" } } }),
    ).toEqual({ quest: { ar: { one: AR.one, many: "gems" }, en: { one: AR.one, many: "gems" } } });
  });

  it("are left alone where both are written, and a coin without a name keeps having none", () => {
    expect(termsInBoth(DEFAULT_TERMS)).toEqual(DEFAULT_TERMS);
    expect(termsInBoth({ currency: { icon: "gem" } })).toEqual({ currency: { icon: "gem" } });
    expect(termsInBoth({})).toEqual({});
  });

  it("still fail the check when a form is in neither, or when anything sent is no word", () => {
    for (const bad of [
      { quest: { ar: NONE, en: NONE } },
      { quest: { ar: { one: "جوهرة" }, en: { one: "gem" } } },
      { quest: { ar: AR, en: { one: 5, many: "gems" } } },
      { quest: { ar: AR, en: "gem" } },
      { quest: { ar: { ...AR, few: "x" } } },
      { quest: "gem" },
      { prize: { ar: AR } },
      [],
      null,
      "x",
    ]) {
      expect(validateEventTerms(termsInBoth(bad)).ok, JSON.stringify(bad)).toBe(false);
    }
  });
});

describe("an event's words as they were written", () => {
  it("are empty in the language that only holds the other's", () => {
    const stored = { ...DEFAULT_TERMS, quest: { ar: EN, en: EN }, player: { ar: AR, en: AR } };
    const written = termsAsWritten(stored);
    expect(written.quest).toEqual({ ar: { one: "", many: "" }, en: EN });
    expect(written.player).toEqual({ ar: AR, en: { one: "", many: "" } });
    expect(written.currency).toEqual(DEFAULT_TERMS.currency);
    expect(termsInBoth(written)).toEqual(stored);
  });
});
