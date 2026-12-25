import { describe, expect, it } from "vitest";
import { clueTokens } from "#src/event/journal.ts";

describe("clueTokens", () => {
  it("reads the same organizer clue in Arabic and English, and turns no other quote into an answer", () => {
    const words = ["North", "Over", "The", "Earth"];
    expect(clueTokens("Read “North Over The Earth”. Use the first letter of each word.")).toEqual(
      words,
    );
    expect(clueTokens("«North Over The Earth». أدخل الحرف الأول من كل كلمة.")).toEqual(words);
    expect(clueTokens("Read «North Over The Earth»")).toEqual([]);
    expect(clueTokens('Enter the first letter of each word in "one two"')).toEqual([]);
  });
});
