import { describe, expect, it } from "vitest";
import {
  DEFAULT_TERMS,
  MESSAGES,
  NO_OVERRIDES,
  createTranslator,
  NO_EVENT_TEXTS,
  readEventTerms,
  readEventTexts,
  type EventTerms,
  type Language,
} from "@questify/shared";
import { withEventWords, withWords } from "#src/i18n/words.ts";

const translate = createTranslator(MESSAGES, NO_OVERRIDES);

const translatorFor = (terms: EventTerms, language: Language) =>
  withWords((key, params) => translate(key, language, params), terms, language);

const MISSIONS = readEventTerms({
  quest: { ar: { one: "مغامرة", many: "مغامرات" }, en: { one: "mission", many: "missions" } },
  category: { ar: { one: "مرحلة", many: "مراحل" }, en: { one: "stage", many: "stages" } },
  player: { ar: { one: "طالب", many: "طلاب" }, en: { one: "student", many: "students" } },
  operator: { ar: { one: "مضيف", many: "مضيفون" }, en: { one: "host", many: "hosts" } },
});

const PRIZES = readEventTexts({
  ar: { "nav.rewards": "الهدايا", "nav.quests": "مغامراتنا" },
  en: { "nav.rewards": "Prizes", "nav.quests": "Daily {questCap}" },
});

const inEvent = (language: Language, terms = DEFAULT_TERMS, texts = PRIZES) =>
  withEventWords((key, params) => translate(key, language, params), terms, texts, language);

describe("withEventWords", () => {
  it("shows an event's renamed label in each language, and Questify's text for any other", () => {
    expect(inEvent("en")("nav.rewards")).toBe("Prizes");
    expect(inEvent("ar")("nav.rewards")).toBe("الهدايا");
    expect(inEvent("en")("nav.scan")).toBe("Scan");
    expect(inEvent("ar")("nav.scan")).toBe(MESSAGES["nav.scan"].ar);
  });

  it("shows Questify's text for every label when the event renamed none", () => {
    expect(inEvent("en", DEFAULT_TERMS, NO_EVENT_TEXTS)("nav.rewards")).toBe("Rewards");
  });

  it("shows a label the event renamed in one language only by that name in both", () => {
    const arabicOnly = readEventTexts({ ar: { "nav.rewards": "الهدايا" } });
    expect(inEvent("en", DEFAULT_TERMS, arabicOnly)("nav.rewards")).toBe("الهدايا");
    expect(inEvent("ar", DEFAULT_TERMS, arabicOnly)("nav.rewards")).toBe("الهدايا");
  });

  it("fills the event's own words into a renamed label that kept one", () => {
    expect(inEvent("en", MISSIONS)("nav.quests")).toBe("Daily Missions");
    expect(inEvent("ar", MISSIONS)("nav.quests")).toBe("مغامراتنا");
  });

  it("does not let the renamed label leak into a text that merely uses the same word", () => {
    expect(inEvent("en")("layout.action.shop")).toBe("Rewards");
  });
});

// That no text of the product hard-codes one of these words is checked over the whole catalogue, in
// `packages/shared/src/i18n/event-words.test.ts`. Here: the app's own translator.
describe("withWords", () => {
  it("shows Questify's own words when the event renames none", () => {
    expect(translatorFor(DEFAULT_TERMS, "en")("nav.quests")).toBe("Quests");
    expect(translatorFor(DEFAULT_TERMS, "ar")("nav.quests")).toBe("المهام");
    expect(translatorFor(DEFAULT_TERMS, "en")("questsTab.notOpen.ended")).toBe(
      "This quest has ended.",
    );
  });

  it("shows an event that renamed 'quest' to 'mission' as Missions, in English", () => {
    const t = translatorFor(MISSIONS, "en");
    expect(t("nav.quests")).toBe("Missions");
    expect(t("questsTab.notOpen.notStarted")).toBe("This mission hasn't started yet.");
    expect(t("history.quest", { title: "Find the fox" })).toBe("Mission: Find the fox");
    expect(t("questsTab.category.inOrder")).toBe("In order: each mission opens the next");
    expect(t("scanner.revealed", { name: "Vault" })).toBe("You found a secret stage: Vault");
  });

  it("shows the Arabic words as the organizer typed them, with their article only as the name of a tab", () => {
    const t = translatorFor(MISSIONS, "ar");
    expect(t("nav.quests")).toBe("المغامرات");
    expect(t("history.quest", { title: "ابحث عن الثعلب" })).toBe("مغامرة: ابحث عن الثعلب");
    expect(t("win.questReward")).toBe("هدية من مغامرة");
    expect(
      t("questsTab.summary", { currency: "جواهر", earned: 1, available: 9, finished: 2, total: 4 }),
    ).toBe("جواهر: 1 من 9 · مغامرات: 2 من 4");
  });

  it("fills the player and operator words into the texts of both", () => {
    expect(translatorFor(MISSIONS, "en")("quests.showMyQr")).toBe("Show your code to the host");
    expect(translatorFor(MISSIONS, "ar")("quests.showMyQr")).toBe("اعرض رمزك على مضيف");
    expect(translatorFor(MISSIONS, "en")("operator.noStations")).toBe(
      "No mission takes student codes yet. Ask the organizer to turn it on.",
    );
    expect(translatorFor(MISSIONS, "ar")("operator.noStations")).toBe(
      "لا شيء يقبل مسح رمز طالب بعد. اطلب من المنظِّم تفعيله.",
    );
  });

  it("lets a screen's own value win over the event's word", () => {
    const t = translatorFor(MISSIONS, "en");
    expect(t("history.quest", { title: "x", questOneCap: "Task" })).toBe("Task: x");
  });

  it("leaves no event-word placeholder unfilled in any text", () => {
    const unfilled = /\{(quest|category|player|operator)(One|Many|Cap|OneCap|Heading)\}/;
    const left = (["ar", "en"] as const).flatMap((language) => {
      const t = translatorFor(MISSIONS, language);
      return Object.keys(MESSAGES).filter((key) => unfilled.test(t(key as keyof typeof MESSAGES)));
    });
    expect(left).toEqual([]);
  });
});
