import { createTranslator, MESSAGES, NO_OVERRIDES } from "@questify/shared";
import { expect, it } from "vitest";
import { shutWords } from "#src/event/shut-words.ts";
import type { Translate } from "#src/i18n/words.ts";

const translate = createTranslator(MESSAGES, NO_OVERRIDES);
const told = {
  t: ((key, params) => translate(key, "en", params)) as Translate,
  language: "en",
  now: Date.parse("2026-12-24T12:00:00Z"),
  zone: "Asia/Riyadh",
} as const;

it("says why a prize cannot be had, and when it opens where that is known", () => {
  expect(shutWords("not_yet", "2026-12-24T18:30:00Z", told)?.label).toBe("Available from 21:30");
  expect(shutWords("not_yet", null, told)?.label).toBe("Available later");
  expect(shutWords("at_desk", null, told)).toMatchObject({ tone: "calm", art: expect.any(String) });
});

it("has no words for a reason this version does not know, and none for a name every object has", () => {
  expect(shutWords("closed_for_prayer", null, told)).toBeNull();
  expect(shutWords("constructor", null, told)).toBeNull();
});
