import { MESSAGES, createTranslator } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { endText, spanUntil } from "#src/event/span-until.ts";

const NOW = Date.parse("2026-12-24T18:00:00Z");
const inMinutes = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();
const translate = createTranslator(MESSAGES);
const ends = (minutes: number, language: "ar" | "en" = "en") =>
  endText(inMinutes(minutes), {
    t: (key, params) => translate(key, language, params),
    language,
    now: NOW,
  });

describe("until when something lasts", () => {
  it("is said in the largest unit, and the last minute as one", () => {
    expect(ends(150)).toBe("Ends in 2 hours");
    expect(ends(0.2)).toBe("Ends in 1 minute");
    expect(spanUntil(inMinutes(0.2), NOW, "ar")).toBe("دقيقة");
  });

  it("is over once that moment has come, also on a card that was left open", () => {
    expect(ends(0)).toBe("Ended");
    expect(ends(-30)).toBe("Ended");
    expect(ends(-30, "ar")).toBe("انتهى الوقت");
  });
});
