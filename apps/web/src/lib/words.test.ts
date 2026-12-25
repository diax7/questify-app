import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MESSAGES, readEventTerms, type MessageKey } from "@questify/shared";
import { translatorFor } from "#src/lib/language.ts";

const MISSIONS = readEventTerms({
  quest: { ar: { one: "مغامرة", many: "مغامرات" }, en: { one: "mission", many: "missions" } },
  category: { ar: { one: "مرحلة", many: "مراحل" }, en: { one: "stage", many: "stages" } },
  player: { ar: { one: "طالب", many: "طلاب" }, en: { one: "student", many: "students" } },
  operator: { ar: { one: "مضيف", many: "مضيفون" }, en: { one: "host", many: "hosts" } },
});

// That no text of the product hard-codes one of these words is checked over the whole catalogue, in
// `packages/shared/src/i18n/event-words.test.ts`. Here: the web's own translator, and who uses it.
describe("the dashboard's texts with an event's own words", () => {
  it("shows Questify's own words when the event renames none", () => {
    expect(translatorFor("en")("quests.addQuest")).toBe("Add quest");
    expect(translatorFor("ar")("quests.addQuest")).toBe("إضافة مهمة");
    expect(translatorFor("ar")("quests.addCategory")).toBe("إضافة فئة");
  });

  it("shows an event that renamed 'quest' to 'mission' as Add mission, in English", () => {
    const t = translatorFor("en", MISSIONS);
    expect(t("quests.addQuest")).toBe("Add mission");
    expect(t("quests.addCategory")).toBe("Add stage");
    expect(t("quests.title")).toBe("Missions");
    expect(t("quests.noQuests")).toBe("No missions in this stage yet");
    expect(t("operators.quests")).toBe("Allowed missions");
    expect(t("events.flashQuests.title")).toBe("Flash missions");
    expect(t("boosts.page.category")).toBe("Stage");
    expect(t("questItems.title")).toBe("Mission items");
    expect(t("operators.title")).toBe("Hosts");
    expect(t("quests.verification.myQr")).toBe("The host scans the student's code");
  });

  it("shows the Arabic words as the organizer typed them, with their article only as the name of a page", () => {
    const t = translatorFor("ar", MISSIONS);
    expect(t("quests.addQuest")).toBe("إضافة مغامرة");
    expect(t("quests.addCategory")).toBe("إضافة مرحلة");
    expect(t("quests.title")).toBe("المغامرات");
    expect(t("events.flashQuests.title")).toBe("مغامرات بوقت محدود");
    expect(t("codes.secret")).toBe("الرمز السري لمرحلة");
    expect(t("questItems.title")).toBe("هدايا مغامرات");
    expect(t("operators.title")).toBe("المضيفون");
    expect(t("quests.verification.myQr")).toBe("مسح رمز طالب في المحطة");
  });

  it("fills a text that names the word twice", () => {
    expect(translatorFor("en", MISSIONS)("questItems.removeBody")).toBe(
      "Items already reserved stay reserved. Unlink it from every mission and stage first.",
    );
  });

  it("leaves no event-word placeholder unfilled in any text", () => {
    const left = (["ar", "en"] as const).flatMap((language) => {
      const t = translatorFor(language, MISSIONS);
      return Object.keys(MESSAGES).filter((key) => EVENT_WORD.test(t(key as MessageKey)));
    });
    expect(left).toEqual([]);
  });
});

const SRC = join(__dirname, "..");

function sourceFiles(): string[] {
  return readdirSync(SRC, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name));
}

const SOURCES = sourceFiles().map((file) => ({ file, text: readFileSync(file, "utf8") }));

/** The keys the dashboard names: literal ones, and every key under a prefix it builds with `${...}`. */
function dashboardKeys(): Set<string> {
  const prefixes = new Set<string>();
  const found = new Set<string>();
  for (const { text } of SOURCES) {
    for (const match of text.matchAll(/`([a-z][A-Za-z.]*\.)\$\{/g)) {
      prefixes.add(match[1] ?? "");
    }
    for (const match of text.matchAll(/"([a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9]+)+)"/g)) {
      if ((match[1] ?? "") in MESSAGES) {
        found.add(match[1] ?? "");
      }
    }
  }
  for (const key of Object.keys(MESSAGES)) {
    if ([...prefixes].some((prefix) => key.startsWith(prefix))) {
      found.add(key);
    }
  }
  return found;
}

const EVENT_WORD = /\{(quest|category|player|operator)(One|Many|Cap|OneCap|Heading)\}/;
/** A translator made without the event's words. Those come second: `translatorFor(language, view.terms)`. */
const QUESTIFYS = /\btranslatorFor\((?!.*, (?:\w+\.)*terms\))/;

describe("the dashboard's source", () => {
  const keys = dashboardKeys();

  it("finds the texts the dashboard uses", () => {
    expect(keys.size).toBeGreaterThan(500);
    expect(keys.has("quests.addQuest")).toBe(true);
    expect(keys.has("quests.invalid.flash")).toBe(true);
  });

  // A text that names an event's word needs the event's translator. The console shows Questify's own words, and
  // the public event page has no other: the event's card does not carry its words.
  it("builds a component's translator with the event's words, not Questify's", () => {
    const worded = [...keys].filter((key) =>
      EVENT_WORD.test(MESSAGES[key as MessageKey].ar + MESSAGES[key as MessageKey].en),
    );
    const namesOne = (text: string): boolean => {
      const starts = [...text.matchAll(/`([a-z][A-Za-z.]*\.)\$\{/g)].map((match) => match[1] ?? "");
      return worded.some(
        (key) => text.includes(`"${key}"`) || starts.some((start) => key.startsWith(start)),
      );
    };
    const direct = SOURCES.filter(({ text }) => QUESTIFYS.test(text) && namesOne(text))
      .map(({ file }) => file.slice(SRC.length + 1))
      .filter(
        (file) =>
          !/^components\/(?:Console\w+|console\/\w+|public\/(?:EventPrizes|QuestStrip))\.tsx$/.test(
            file,
          ),
      );
    expect(direct).toEqual([]);
  });

  it("calls the translator hook only in components and hooks", () => {
    const misplaced: string[] = [];
    for (const { file, text } of SOURCES) {
      let enclosing = "";
      for (const line of text.split(/\r?\n/)) {
        enclosing = /^(?:export )?(?:async )?function (\w+)/.exec(line)?.[1] ?? enclosing;
        const isHookOrComponent = /^[A-Z]/.test(enclosing) || enclosing.startsWith("use");
        if (line.includes("useTranslator(") && !line.includes("import") && !isHookOrComponent) {
          misplaced.push(`${file.slice(SRC.length + 1)}: ${enclosing}`);
        }
      }
    }
    expect(misplaced).toEqual([]);
  });
});
