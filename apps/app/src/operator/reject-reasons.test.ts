import { createTranslator, MESSAGES, REJECTION_REASONS, REJECTION_WORDS } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { REJECT_REASONS, reasonIn, usualReason } from "#src/operator/reject-reasons.ts";

const translate = createTranslator(MESSAGES);

describe("reasonIn", () => {
  it.each(REJECT_REASONS)("says %s in the reader's language, whoever picked it", (key) => {
    const { ar, en } = MESSAGES[key];
    expect(reasonIn(ar, (known) => translate(known, "en"))).toBe(en);
    expect(reasonIn(en, (known) => translate(known, "ar"))).toBe(ar);
  });

  it("leaves words the operator wrote as they are", () => {
    expect(reasonIn("The lantern is not lit", (known) => translate(known, "ar"))).toBe(
      "The lantern is not lit",
    );
  });
});

describe("usualReason", () => {
  it.each(REJECTION_REASONS)("knows %s by its words in both languages", (reason) => {
    const { ar, en } = MESSAGES[REJECTION_WORDS[reason]];
    expect([usualReason(ar), usualReason(en)]).toEqual([reason, reason]);
  });

  it("knows nothing of the operator's own words", () => {
    expect(usualReason("The lantern is not lit")).toBeUndefined();
    expect(usualReason("")).toBeUndefined();
  });
});
