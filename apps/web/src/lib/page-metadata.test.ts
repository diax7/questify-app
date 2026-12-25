import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closedPage, openPage } from "#src/lib/page-metadata.ts";

const PAGES = join(import.meta.dirname, "..", "app", "[lang]");

beforeEach(() => {
  vi.stubEnv("API_ORIGIN", "http://127.0.0.1:3000");
  vi.stubEnv("DASHBOARD_ORIGIN", "https://questify.nafes.com");
});
afterEach(() => vi.unstubAllEnvs());

describe("what a page says about itself", () => {
  it("gives a public page its name, a line about it and its address in both languages", () => {
    const help = openPage("ar", {
      path: "/help",
      title: "faq.title",
      says: "visit.meta.questions",
    });
    expect(help.title).toBe("الأسئلة الشائعة");
    expect(help.description).toContain("Questify");
    expect(help.alternates).toEqual({
      canonical: "https://questify.nafes.com/ar/help",
      languages: {
        ar: "https://questify.nafes.com/ar/help",
        en: "https://questify.nafes.com/en/help",
      },
    });
    expect(help.openGraph).toMatchObject({ title: "الأسئلة الشائعة", locale: "ar_SA" });
  });

  it("shows a shared link with Questify's picture in the page's language, by its whole address", () => {
    const { openGraph, twitter } = openPage("ar", { path: "" });
    expect(openGraph?.images).toEqual([
      expect.objectContaining({ url: "https://questify.nafes.com/site/share-ar.jpg", width: 1200 }),
    ]);
    expect(twitter).toEqual({ card: "summary_large_image" });
  });

  it("says Questify after the first page's name too, which the layout's own rule does not reach", () => {
    const first = openPage("en", { path: "", title: "visit.headline" });
    expect(first.title).toEqual({ absolute: "Complete quests. Win real prizes. · Questify" });
    expect(first.openGraph).toMatchObject({ title: "Complete quests. Win real prizes." });
  });

  it("leaves the title of a signed-in person's home to the layout, which calls it Questify", () => {
    const home = openPage("en", { path: "" });
    expect(home).not.toHaveProperty("title");
    expect(home.openGraph).toMatchObject({ title: "Questify" });
  });

  it("names a private page and keeps it out of search engines and other sites' logs", () => {
    expect(closedPage("en", "surveyShared.title")).toEqual({
      title: "Survey results",
      robots: { index: false, follow: false },
      referrer: "no-referrer",
    });
  });

  it("says nothing in a language that does not exist", () => {
    expect(openPage("fr", { path: "/help", title: "faq.title" })).toEqual({});
    expect(closedPage("fr", "faq.title")).not.toHaveProperty("title");
  });
});

/** Behind a sign-in the page's heading names the tab (`ui/page-heading.ts`), and the not-found page has its own. */
const NAMED_BY_THE_SHELL = /^(?:console|organizers\/\[organizerId\]|\[\.\.\.rest\])(?:\/|$)/u;

const pages = readdirSync(PAGES, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.name === "page.tsx")
  .map((entry) => relative(PAGES, entry.parentPath))
  .filter((folder) => !NAMED_BY_THE_SHELL.test(folder));

describe("every page that opens without a sign-in", () => {
  it.each(pages)("/%s names itself (CP8)", (folder) => {
    expect(readFileSync(join(PAGES, folder, "page.tsx"), "utf8")).toMatch(
      /export (?:const|async function) generateMetadata/u,
    );
  });
});
