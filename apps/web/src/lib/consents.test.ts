import { describe, expect, it } from "vitest";
import { aroundName, CONSENTS } from "#src/lib/consents.ts";
import { translatorFor } from "#src/lib/language.ts";
import { DOCUMENT_NAMES } from "#src/lib/legal-names.ts";

const DOCUMENTS = {
  terms: "organizer_terms",
  dpa: "organizer_dpa",
  contentRules: "organizer_content_rules",
} as const;
const FIELDS = ["terms", "dpa", "contentRules"] as const;

describe("what an organizer agrees to", () => {
  it.each(["ar", "en"] as const)(
    "has the name of its document in each sentence (%s)",
    (language) => {
      const t = translatorFor(language);
      for (const field of FIELDS) {
        const sentence = t(CONSENTS[field]);
        const name = t(DOCUMENT_NAMES[DOCUMENTS[field]]);
        const [before, link, after] = aroundName(sentence, name);
        expect(before.trim(), sentence).not.toBe("");
        expect(link.toLowerCase(), sentence).toBe(name.toLowerCase());
        // Not one letter of the legal text is lost or changed.
        expect(before + link + after).toBe(sentence);
      }
    },
  );

  it("is the link as a whole when it does not hold the name", () => {
    expect(aroundName("I accept the terms", "Content rules")).toEqual([
      "",
      "I accept the terms",
      "",
    ]);
  });
});
