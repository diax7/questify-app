import { APP_MESSAGES } from "@questify/shared";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PAGES_ONLY, barOf } from "#src/lib/console-translations.ts";

const REPO = join(import.meta.dirname, "../../../..");

/** The lists of the texts, and the code around them, name every text and show none. */
const LISTS = "packages/shared/src/i18n/";

const all = (text: string, pattern: RegExp): string[] =>
  [...text.matchAll(pattern)].map((match) => match[1] ?? "");

/**
 * The keys the app and the shared code name: whole, as the start of a key they put together, or as the part in front of a
 * dot that a helper adds. The same reading as `packages/shared/src/i18n/readers.test.ts`.
 */
function named(keys: readonly string[]): ReadonlySet<string> {
  const text = ["apps/app/app", "apps/app/src", "packages/shared/src"]
    .flatMap((folder) =>
      readdirSync(join(REPO, folder), { recursive: true, encoding: "utf8" }).map(
        (file) => `${folder}/${file.replaceAll("\\", "/")}`,
      ),
    )
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file) && !file.startsWith(LISTS))
    .map((file) => readFileSync(join(REPO, file), "utf8"))
    .join("\n");
  const whole = new Set(all(text, /["'`]([a-z]\w*(?:\.\w+)+)["'`]/g));
  const starts = [
    ...all(text, /`([a-z]\w*\.[\w.]*)\$\{/g),
    ...all(text, /["'`]([a-z]\w*\.[\w.]*)["'`]\s*\+/g),
    ...[...whole].map((part) => `${part}.`),
  ];
  return new Set(
    keys.filter((key) => whole.has(key) || starts.some((start) => key.startsWith(start))),
  );
}

describe("the texts of the app's own list", () => {
  // The rest is held already: written out by the server, or known to be the pages'.
  const keys = Object.keys(APP_MESSAGES).filter(
    (key) => barOf(key) !== "locked" && !PAGES_ONLY.some((start) => key.startsWith(start)),
  );
  const read = named(keys);

  it("are all named by the app or the shared code", () => {
    expect(keys.length).toBeGreaterThan(1000);
    const unread = keys
      .filter((key) => !read.has(key))
      .map((key) => `delete "${key}" from app.ts, or move it to pages.ts when a page shows it`);
    expect(unread).toEqual([]);
  });
});
