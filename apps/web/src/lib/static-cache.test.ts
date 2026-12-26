import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PACKED_SCRIPTS, STATIC_FILE_RULES } from "#src/lib/static-cache.ts";

const PUBLIC = join(import.meta.dirname, "..", "..", "public");

/** Every file under `public/`, as the address it is served at; `play/` is the generated player build (gitignored). */
function addresses(folder: string, prefix = ""): string[] {
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => prefix !== "" || entry.name !== "play")
    .flatMap((entry) =>
      entry.isDirectory()
        ? addresses(join(folder, entry.name), `${prefix}/${entry.name}`)
        : [`${prefix}/${entry.name}`],
    );
}

/** A rule's source as a pattern: the three forms the rules use, `:name(a|b)`, `:name*` and a plain `:name`. */
function pattern(source: string): RegExp {
  const text = source
    .replace(/\./g, "\\.")
    .replace(/:[a-z]+(?![a-z(*])/g, "[^/]+")
    .replace(/:[a-z]+\(([^)]+)\)/g, "(?:$1)")
    .replace(/:[a-z]+\*/g, ".*");
  return new RegExp(`^${text}$`);
}

describe("the cache rules for the files in public/", () => {
  const rules = STATIC_FILE_RULES.map((rule) => ({
    matches: pattern(rule.source),
    value: rule.headers.find((header) => header.key === "Cache-Control")?.value ?? "",
  }));

  it.each(addresses(PUBLIC))("%s is covered by exactly one rule", (address) => {
    expect(rules.filter((rule) => rule.matches.test(address))).toHaveLength(1);
  });

  it.each(["/art", "/art/", "/brand/missing", "/site/missing.gif", "/art/a/b.txt"])(
    "%s, which is no file of the art, is covered by no rule",
    (address) => {
      expect(rules.filter((rule) => rule.matches.test(address))).toHaveLength(0);
    },
  );

  it("keeps only the versioned decoder and the hashed player build for a year", () => {
    const year = rules.filter((rule) => rule.value.includes("immutable"));
    expect(year).toHaveLength(3);
    expect(year[0]?.matches.test("/zxing/zxing_reader-3.1.9.wasm")).toBe(true);
  });

  it.each([
    "/play/_expo/static/js/web/entry-4ba5283d49d67717391304b9e8999e0e.js",
    "/play/assets/assets/icons/flame.c2a93ac71c7488df14e3874578a52dcc.webp",
  ])("keeps the player build's hashed file %s for a year", (address) => {
    const hit = rules.filter((rule) => rule.matches.test(address));
    expect(hit).toHaveLength(1);
    expect(hit[0]?.value).toContain("immutable");
  });

  it("lets a page without an origin read the player build's hashed files, and no other file", () => {
    const open = STATIC_FILE_RULES.filter((rule) =>
      rule.headers.some((header) => header.key === "Access-Control-Allow-Origin"),
    );
    expect(open.map((rule) => rule.source)).toEqual(["/play/_expo/:file*", "/play/assets/:file*"]);
  });

  it.each(["/play", "/play/", "/play/index.html", "/play/metadata.json", "/play/event/1"])(
    "%s, the player page, is covered by no rule (it stays no-store)",
    (address) => {
      expect(rules.filter((rule) => rule.matches.test(address))).toHaveLength(0);
    },
  );
});

describe("the player build's packed scripts", () => {
  const asks = new RegExp(`^${PACKED_SCRIPTS.has[0].value}$`);

  it.each(["gzip, deflate, br, zstd", "br", "gzip, br;q=1.0"])(
    "go to a browser that says %s",
    (says) => expect(says).toMatch(asks),
  );

  it.each(["gzip, deflate", "identity", "", "x-brotli-like", "abr"])(
    "do not go to one that says '%s'",
    (says) => expect(says).not.toMatch(asks),
  );

  it("are named beside the scripts themselves, and say what they are and for whom", () => {
    expect(PACKED_SCRIPTS.destination).toBe(PACKED_SCRIPTS.source.replace("([^/]+\\.js)", ".br"));
    expect(PACKED_SCRIPTS.headers.map(({ key, value }) => `${key}: ${value}`)).toEqual([
      "Content-Encoding: br",
      "Content-Type: application/javascript; charset=UTF-8",
      "Vary: Accept-Encoding",
    ]);
  });
});
