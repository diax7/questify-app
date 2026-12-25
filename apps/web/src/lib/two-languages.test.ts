import { describe, expect, it } from "vitest";
import { onlyIn } from "#src/lib/two-languages.ts";

describe("where a text stands in one language only", () => {
  it("names the language it is written in, whichever of the two it is", () => {
    expect(onlyIn({ ar: "بوابة الواحة", en: "" })).toBe("ar");
    expect(onlyIn({ ar: "", en: "Oasis gate" })).toBe("en");
  });

  it("does not count blanks as written", () => {
    expect(onlyIn({ ar: "  ", en: "Oasis gate" })).toBe("en");
    expect(onlyIn({ ar: " ", en: "\n" })).toBe("none");
  });

  it("says nothing about a text in both", () => {
    expect(onlyIn({ ar: "بوابة الواحة", en: "Oasis gate" })).toBeNull();
  });
});
