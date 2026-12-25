import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CLOSED_PAGES,
  FOUND_PAGES,
  LISTED_PAGES,
  hasSitemap,
  robotsFor,
  sitemapFor,
} from "#src/lib/search-engines.ts";

const SITE = "https://questify.nafes.com";
const COPY = "https://questify-demo.example";

const PAGES = join(import.meta.dirname, "..", "app", "[lang]");

/** The first word of every address there is, without the event pages (each says for itself) and the not-found page. */
const folders = readdirSync(PAGES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !["e", "[...rest]"].includes(entry.name))
  .map(({ name }) => name);

const wordOf = (path: string): string => path.split("/")[1] ?? "";

describe("which pages a search engine may list", () => {
  it.each(folders)("says so for /%s, exactly once", (folder) => {
    const open = [...LISTED_PAGES, ...FOUND_PAGES].some((path) => wordOf(path) === folder);
    const closed = CLOSED_PAGES.some((path) => wordOf(path) === folder);
    expect([open, closed].filter(Boolean)).toHaveLength(1);
  });

  it("never hides an open page behind the start of a closed one's address", () => {
    const open = [...LISTED_PAGES, ...FOUND_PAGES, "/e/LANTERN"];
    const hidden = open.filter((path) => CLOSED_PAGES.some((closed) => path.startsWith(closed)));
    expect(hidden).toEqual([]);
  });
});

describe("robots.txt", () => {
  it("opens the public pages and closes the dashboard, the console, the player's app and every private link", () => {
    const { rules, sitemap } = robotsFor("public", SITE);
    expect(sitemap).toBe(`${SITE}/sitemap.xml`);
    expect(rules).toMatchObject({ userAgent: "*", allow: ["/", "/v1/public/"] });
    const { disallow } = rules as { disallow: string[] };
    for (const path of [
      "/ar/console",
      "/en/organizers",
      "/ar/account",
      "/play",
      "/en/s/",
      "/v1/",
    ]) {
      expect(disallow).toContain(path);
    }
  });

  it("closes the console's own host, and every copy of the site", () => {
    const nothing = { rules: { userAgent: "*", disallow: "/" } };
    expect(robotsFor("console", SITE)).toEqual(nothing);
    expect(robotsFor("public", COPY)).toEqual(nothing);
    expect(robotsFor("public", "http://localhost:3300")).toEqual(nothing);
    expect([SITE, COPY].map(hasSitemap)).toEqual([true, false]);
  });
});

describe("the sitemap", () => {
  it("names each public page and each listed event in both languages, and nothing else", () => {
    const entries = sitemapFor(SITE, ["LANTERN"]);
    expect(entries).toHaveLength((LISTED_PAGES.length + 1) * 2);
    expect(entries.slice(0, 2).map(({ url }) => url)).toEqual([`${SITE}/ar`, `${SITE}/en`]);
    expect(entries.at(-1)).toEqual({
      url: `${SITE}/en/e/LANTERN`,
      alternates: { languages: { ar: `${SITE}/ar/e/LANTERN`, en: `${SITE}/en/e/LANTERN` } },
    });
  });
});
