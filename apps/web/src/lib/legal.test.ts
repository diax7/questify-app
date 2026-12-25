import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LEGAL_DOCUMENT_IDS, type Language, type LegalText } from "@questify/shared";
import { legalBlocks, legalParts, publishedDay, shownLegal } from "#src/lib/legal.ts";

const PUBLISHED: LegalText = {
  document: "terms_of_use",
  version: "1.0",
  publishedAt: "2026-12-24T21:30:00.000Z",
  ar: "نص",
  en: "Text",
};

/** One language of a draft: the Arabic half inside its right-to-left block, or everything after it. */
function draftHalf(id: string, language: Language): string {
  const folder = join(import.meta.dirname, "..", "..", "..", "..", "docs", "legal");
  const draft = readFileSync(join(folder, `${id.replaceAll("_", "-")}.md`), "utf8");
  const [, afterStart = ""] = draft.split('<div dir="rtl" lang="ar">\n');
  const [arabic = "", english = ""] = afterStart.split("\n</div>\n");
  return language === "ar" ? arabic : english;
}

describe("legalBlocks", () => {
  it("reads headings, paragraphs and lists as plain text", () => {
    const text = [
      "## The terms",
      "",
      "**Points** are earned",
      "in two lines.",
      "- one",
      "- [two](https://x.test)",
      "After the list.",
    ].join("\n");
    expect(legalBlocks(text)).toEqual([
      { kind: "heading", level: 2, text: "The terms" },
      { kind: "paragraph", text: "Points are earned in two lines." },
      { kind: "list", items: ["one", "two"] },
      { kind: "paragraph", text: "After the list." },
    ]);
  });

  it("never passes HTML or a link's address through", () => {
    expect(legalBlocks("<script>alert(1)</script>\n[x](javascript:y)")).toEqual([
      { kind: "paragraph", text: "x" },
    ]);
  });

  it("keeps an indented line in its list item, and items with an empty line between them in one list", () => {
    const text =
      "- You must be 13 or older:\n  the year counts.\n\n- One account each.\r\n\r\nNew.";
    expect(legalBlocks(text)).toEqual([
      { kind: "list", items: ["You must be 13 or older: the year counts.", "One account each."] },
      { kind: "paragraph", text: "New." },
    ]);
  });

  it("reads a table: its column names, then its rows", () => {
    const text = "| Data | Kept |\n|---|:---:|\n| Tickets | **2** years |\n| Codes | |\nAfter it.";
    expect(legalBlocks(text)).toEqual([
      {
        kind: "table",
        head: ["Data", "Kept"],
        rows: [
          ["Tickets", "2 years"],
          ["Codes", ""],
        ],
      },
      { kind: "paragraph", text: "After it." },
    ]);
  });

  it("starts a paragraph at a clause with its own number, and keeps the number", () => {
    const text =
      "1. First clause\ngoes on.\n2) Second.\n3.1 A part of the third.\nWithin\n30 days.";
    expect(legalBlocks(text)).toEqual([
      { kind: "paragraph", text: "1. First clause goes on." },
      { kind: "paragraph", text: "2) Second." },
      { kind: "paragraph", text: "3.1 A part of the third. Within 30 days." },
    ]);
  });

  it("reads a text of the greatest length at once, whatever it is made of", () => {
    const began = performance.now();
    for (const part of ["|", "-", "[", "**", "1.", "#", " ", "|-"]) {
      legalBlocks(`${part.repeat(100_000 / part.length)}x`);
    }
    expect(performance.now() - began).toBeLessThan(2000);
  });
});

describe("legalParts", () => {
  it("leaves out the text's own title and makes a section of each heading under it", () => {
    const text = "## Terms\n\nBefore.\n\n### 1. Who\n\nUs.\n\n#### Closer\n\n### 2. What\n\nThis.";
    expect(legalParts(text)).toEqual({
      lead: [{ kind: "paragraph", text: "Before." }],
      sections: [
        {
          id: "part-1",
          title: "1. Who",
          blocks: [
            { kind: "paragraph", text: "Us." },
            { kind: "heading", level: 4, text: "Closer" },
          ],
        },
        { id: "part-2", title: "2. What", blocks: [{ kind: "paragraph", text: "This." }] },
      ],
    });
  });

  it("keeps every heading of a text that has no title of its own", () => {
    const { lead, sections } = legalParts("## 1. Who\n\nUs.\n\n## 2. What\n\nThis.");
    expect(lead).toEqual([]);
    expect(sections.map(({ title }) => title)).toEqual(["1. Who", "2. What"]);
  });

  it("shows a text without any heading, and one that is only a title, as they are", () => {
    expect(legalParts("Be kind.")).toEqual({
      lead: [{ kind: "paragraph", text: "Be kind." }],
      sections: [],
    });
    expect(legalParts("# Terms")).toEqual({ lead: [], sections: [] });
  });

  it.each([...LEGAL_DOCUMENT_IDS])("reads the %s draft in both languages", (id) => {
    for (const language of ["ar", "en"] as const) {
      const { sections } = legalParts(draftHalf(id, language));
      expect(sections.length).toBeGreaterThan(5);
      expect(sections.every(({ title, blocks }) => title !== "" && blocks.length > 0)).toBe(true);
      expect(JSON.stringify(sections)).not.toContain("|--");
    }
  });
});

describe("shownLegal", () => {
  it("gives the reader's language, and the other one when only that is published", () => {
    expect(shownLegal(PUBLISHED, "ar")).toEqual({ language: "ar", text: "نص" });
    expect(shownLegal({ ...PUBLISHED, ar: null }, "ar")).toEqual({ language: "en", text: "Text" });
  });

  it("gives nothing for a version without a text, nor for one with an open place", () => {
    expect(shownLegal({ ...PUBLISHED, ar: null, en: null }, "en")).toBeNull();
    const open = { ...PUBLISHED, ar: "نص {{CR_NUMBER}}", en: "Text {{CR_NUMBER" };
    expect(shownLegal(open, "ar")).toBeNull();
    expect(shownLegal({ ...open, en: "Text" }, "ar")).toEqual({ language: "en", text: "Text" });
  });
});

describe("publishedDay", () => {
  it("writes the day in Riyadh with western digits", () => {
    expect(publishedDay(PUBLISHED.publishedAt, "en")).toBe("25 December 2026");
    expect(publishedDay(PUBLISHED.publishedAt, "ar")).toBe("25 ديسمبر 2026");
  });
});
