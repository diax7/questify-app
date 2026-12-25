import { describe, expect, it } from "vitest";
import { MESSAGES, REJECTION_REASONS, REJECTION_WORDS } from "@questify/shared";

describe("the usual reasons of a rejection", () => {
  it("each have words of their own in both languages", () => {
    expect(Object.keys(REJECTION_WORDS)).toEqual([...REJECTION_REASONS]);
    for (const language of ["ar", "en"] as const) {
      const words = REJECTION_REASONS.map((reason) => MESSAGES[REJECTION_WORDS[reason]][language]);
      expect(new Set(words).size, language).toBe(REJECTION_REASONS.length);
      expect(words, language).not.toContain("");
    }
  });
});
