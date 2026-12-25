import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { joinCard, MESSAGES, nameNoticeKey } from "@questify/shared";
import { describe, expect, it } from "vitest";
import * as refusals from "#src/auth/http-errors";
import { HttpError } from "#src/http-error";

/**
 * The API sends a text as it stands, in both languages: it fills no placeholder. A text with one would reach the person
 * as "{questOne}", and a word an event can rename (FR-941, FR-942) would be wrong in that event, so neither may stand in
 * a text the server sends.
 */
const SOURCE = import.meta.dirname;
const PLACE = /\{\w+\}/;
/** Files that fill the places themselves, with a translator of their own. */
const TRANSLATES = new Set(["analytics/exports.ts"]);

const sourceFiles = readdirSync(SOURCE, { recursive: true, encoding: "utf8" }).filter(
  (file) => file.endsWith(".ts") && !file.endsWith(".test.ts") && !TRANSLATES.has(file),
);

/** The shared texts the server names in a file that sends them. */
const sentKeys = (): readonly string[] => {
  const keys = new Set<string>([joinCard(true).title, ...joinCard(true).receives]);
  for (const display of ["both", "full_name"] as const) {
    for (const audience of ["staff", "everyone"] as const) {
      const key = nameNoticeKey(display, audience);
      if (key !== null) keys.add(key);
    }
  }
  for (const file of sourceFiles) {
    const source = readFileSync(join(SOURCE, file), "utf8");
    if (!source.includes("MESSAGES[")) continue;
    for (const [, key = ""] of source.matchAll(/"([a-zA-Z]+(?:\.[a-zA-Z0-9]+)+)"/g)) {
      if (Object.hasOwn(MESSAGES, key)) keys.add(key);
    }
  }
  return [...keys];
};

/** The refusals that are made from an argument, as examples. `waitRefused` has no text of its own: it picks one of two. */
const FROM_AN_ARGUMENT: Readonly<Record<string, readonly HttpError[]>> = {
  joinDomainRequired: [refusals.joinDomainRequired(["example.com"])],
  souvenirInUse: [
    refusals.souvenirInUse("category", "category"),
    refusals.souvenirInUse("quest", "quest"),
    refusals.souvenirInUse("quest", "category"),
  ],
  waitRefused: [],
};

/** What a refusal's maker makes. One that cannot do without an argument has to give an example above. */
const madeBy = (name: string, make: () => unknown): unknown => {
  try {
    return make();
  } catch {
    throw new Error(`${name} needs an argument: give an example of it in FROM_AN_ARGUMENT`);
  }
};

/** Every refusal the server can answer, by the name it is made with. */
const refused = (): readonly (readonly [string, HttpError])[] =>
  Object.entries(refusals).flatMap(([name, value]) => {
    const makers = typeof value === "function" ? [value] : Object.values(value);
    const made =
      FROM_AN_ARGUMENT[name] ??
      makers
        .filter((maker) => typeof maker === "function")
        .map((maker) => madeBy(name, maker as () => unknown));
    return made
      .filter((error) => error instanceof HttpError)
      .map((error) => [name, error] as const);
  });

/** The console and the store reviewer's demo belong to no event: they keep Questify's own words. */
const NO_EVENT = new Set([
  "CATALOG_CONFLICTS",
  "invalidQuestify",
  "questifyConflict",
  "reviewDemoContactHeld",
  "reviewDemoLocked",
  "reviewNoneLeft",
  "tierNotEarned",
  "usernameUnchanged",
]);
const RENAMABLE_EN = /\b(?:quests?|categor(?:y|ies)|players?|operators?)\b/i;
const RENAMABLE_AR = /مهم[ةت]|مهام|فئ[ةت]|فئات|لاعب|مشغّل/;

describe("the texts the server sends", () => {
  it("finds the shared texts and the refusals it checks", () => {
    expect(sentKeys().length).toBeGreaterThan(30);
    expect(refused().length).toBeGreaterThan(400);
  });

  it("hold no place that nobody fills", () => {
    const open = sentKeys().filter((key) => {
      const text = MESSAGES[key as keyof typeof MESSAGES];
      return PLACE.test(text.en) || PLACE.test(text.ar);
    });
    expect(open).toEqual([]);
    for (const [name, error] of refused()) {
      expect(error.envelope.message.en, name).not.toMatch(PLACE);
      expect(error.envelope.message.ar, name).not.toMatch(PLACE);
    }
  });

  it("name no word an event can rename", () => {
    for (const [name, error] of refused()) {
      if (NO_EVENT.has(name)) continue;
      expect(error.envelope.message.en, name).not.toMatch(RENAMABLE_EN);
      expect(error.envelope.message.ar, name).not.toMatch(RENAMABLE_AR);
    }
  });

  // The rest of the glossary is checked over the shared texts (`packages/shared/src/i18n/writing.test.ts`).
  it("are written like every other text: a comma from a thousand on, one word for a limit, contractions", () => {
    for (const [name, error] of refused()) {
      const { ar, en } = error.envelope.message;
      expect(`${ar} ${en}`, name).not.toMatch(/(?<![\w,.:/-])\d{4,}/);
      expect(ar, name).not.toMatch(/الحد الأعلى/);
      expect(en, name).not.toMatch(
        /\b(?:cannot|(?:is|are|was|were|do|does|did|could|has|have) not)\b/i,
      );
    }
  });

  it("hold a domain left to right inside an Arabic sentence", () => {
    const { ar, en } = refusals.joinDomainRequired(["acme.sa", "najd.sa"]).envelope.message;
    expect(ar).toBe(
      "تقبل هذه الفعالية بريدًا مؤكَّدًا على: \u2066@acme.sa\u2069، \u2066@najd.sa\u2069",
    );
    expect(en).toBe("This event takes a verified email at: @acme.sa, @najd.sa");
  });

  it("answer a hidden thing with the very words of a missing one", () => {
    expect(refusals.hiddenNotFound().envelope).toEqual(refusals.notFound().envelope);
  });
});
