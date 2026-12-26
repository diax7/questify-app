import { MESSAGES, type MessageKey } from "@questify/shared";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nameOf, publicFiles, sourceOf, webFiles } from "#src/lib/page-imports.test-data.ts";
import { PUBLIC_TEXT_KEYS } from "#src/lib/public-text-keys.ts";
import * as browser from "#src/lib/texts.browser.ts";
import * as server from "#src/lib/texts.ts";

const UPDATE = "pnpm exec vitest run apps/web/src/lib/public-texts.test.ts -u";

const all = (text: string, pattern: RegExp): string[] =>
  [...text.matchAll(pattern)].map((match) => match[1] ?? "");

/**
 * The texts a source names: whole (`"quests.done"`), as the start of a key it puts together (`` `players.${status}` ``), or
 * as the part in front of a dot that a helper adds. The same reading as `packages/shared/src/i18n/readers.test.ts`.
 */
function named(text: string): MessageKey[] {
  const whole = all(text, /["'`]([a-z]\w*(?:\.\w+)+)["'`]/g);
  const starts = [
    ...all(text, /`([a-z]\w*\.[\w.]*)\$\{/g),
    ...all(text, /["'`]([a-z]\w*\.[\w.]*)["'`]\s*\+/g),
    ...whole.map((part) => `${part}.`),
  ];
  const wanted = new Set(whole);
  return (Object.keys(MESSAGES) as MessageKey[]).filter(
    (key) => wanted.has(key) || starts.some((start) => key.startsWith(start)),
  );
}

/** The lists of the texts name every one of them and show none. */
const isList = (file: string): boolean => nameOf(file).startsWith("packages/shared/src/i18n/");
const isTheList = (file: string): boolean => file.endsWith("/lib/public-text-keys.ts");

const written = (keys: readonly string[]): string =>
  `import type { MessageKey } from "@questify/shared";

/** The texts the public pages name (\`public-texts.ts\`). Written by a test: \`${UPDATE}\`. */
export const PUBLIC_TEXT_KEYS = [
${keys.map((key) => `  "${key}",\n`).join("")}] as const satisfies readonly MessageKey[];
`;

describe("the texts a public page brings along", () => {
  const files = publicFiles().filter((file) => !isList(file) && !isTheList(file));

  it("are all that its code names", async () => {
    const keys = [...new Set(files.flatMap((file) => named(sourceOf(file))))].toSorted();
    await expect(
      written(keys),
      `A public page names other texts than before. Write them down: ${UPDATE}`,
    ).toMatchFileSnapshot(join(import.meta.dirname, "public-text-keys.ts"));
  });

  it("are named with the area they stand in, or nobody could tell which ones a page needs", () => {
    expect(files.filter((file) => /\bt\(\s*`\$\{/.test(sourceOf(file))).map(nameOf)).toEqual([]);
  });

  it("are the few of a guest, not the table of the whole product", () => {
    const whole = files.filter(
      (file) => !file.includes("/lib/texts") && /\b(?:APP_|PAGE_)?MESSAGES\b/.test(sourceOf(file)),
    );
    expect(whole.map(nameOf)).toEqual([]);
    expect(PUBLIC_TEXT_KEYS.length).toBeLessThan(600);
  });
});

/** What stands at the left edge up to the next line that does: the statements of a formatted file. */
const statements = (file: string): string[] => sourceOf(file).split(/\n(?=[a-z])/);

const isValue = (statement: string): boolean =>
  /^(?:export )?const /.test(statement) && !/=>|\bfunction\b/.test(statement);

/** What gives a text in this file: `translatorFor`, and the functions around it. */
const readers = (file: string): string[] => [
  "translatorFor",
  ...statements(file)
    .filter((statement) => !isValue(statement) && statement.includes("translatorFor("))
    .flatMap((statement) => /^(?:export )?(?:const|function) (\w+)/.exec(statement)?.[1] ?? []),
];

describe("a text", () => {
  it("is read when it is shown, never while a file loads: the browser has none of them yet", () => {
    const early = webFiles().filter((file) => {
      const calls = readers(file).map((name) => new RegExp(String.raw`\b${name}\(`));
      return statements(file)
        .filter(isValue)
        .some((statement) => calls.some((call) => call.test(statement)));
    });
    expect(early.map(nameOf)).toEqual([]);
  });
});

describe("the browser's half", () => {
  afterEach(() => vi.restoreAllMocks());

  it("can do what the server's can", () => {
    const same: typeof server = browser;
    expect(Object.keys(same).toSorted()).toEqual(Object.keys(server).toSorted());
  });

  it("shows what the page brought along, in each language it brought", () => {
    browser.keepTexts("ar", { "trail.show": "إظهار" });
    browser.keepTexts("en", { "trail.show": "Show" });
    expect(browser.textOf("trail.show", "ar")).toBe("إظهار");
    expect(browser.textOf("trail.show", "en")).toBe("Show");
  });

  it("leaves out a text that did not come, and names it in the log instead of showing its key", () => {
    const log = vi.spyOn(console, "error").mockReturnValue(undefined);
    expect(browser.textOf("trail.hide", "en")).toBe("");
    expect(log).toHaveBeenCalledWith(expect.stringContaining("trail.hide"));
  });

  it("has every text once a team's page has brought the table, and reads a key nobody wrote as the server does", () => {
    browser.keepAllTexts(MESSAGES);
    expect(browser.textOf("trail.hide", "en")).toBe(MESSAGES["trail.hide"].en);
    const unknown = "trail.nothing" as MessageKey;
    expect(browser.textOf(unknown, "en")).toBe(server.textOf(unknown, "en"));
  });
});
