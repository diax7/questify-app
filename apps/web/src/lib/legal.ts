import { openLegalPlaces, type Language, type LegalText } from "@questify/shared";
import { otherLanguage } from "#src/lib/language.ts";

export type LegalBlock =
  | Readonly<{ kind: "heading"; level: number; text: string }>
  | Readonly<{ kind: "paragraph"; text: string }>
  | Readonly<{ kind: "list"; items: readonly string[] }>
  | Readonly<{ kind: "table"; head: readonly string[]; rows: readonly (readonly string[])[] }>;

export type LegalSection = Readonly<{
  /** The place a link in the contents list goes to. */
  id: string;
  title: string;
  blocks: readonly LegalBlock[];
}>;

/** A document as its page shows it: what stands before the first section, then the sections. */
export type LegalParts = Readonly<{
  lead: readonly LegalBlock[];
  sections: readonly LegalSection[];
}>;

/** A text as a reader gets it, and the language it is in. */
export type ShownLegal = Readonly<{ language: Language; text: string }>;

/** The day a version was published: "24 December 2026", «24 ديسمبر 2026». */
export const publishedDay = (publishedAt: string, language: Language): string =>
  new Intl.DateTimeFormat(language === "ar" ? "ar-u-ca-gregory-nu-latn" : "en-GB", {
    timeZone: "Asia/Riyadh",
    dateStyle: "long",
  }).format(new Date(publishedAt));

/**
 * The published text a reader gets: the page's language, else the other one. Null when there is none, and as a last
 * guard when it still has an open place ("{{CR_NUMBER}}"): such a text cannot be published (console spec (f) 5).
 */
export function shownLegal(text: LegalText, language: Language): ShownLegal | null {
  for (const shown of [language, otherLanguage(language)]) {
    const words = text[shown];
    if (words !== null && openLegalPlaces(words).length === 0) {
      return { language: shown, text: words };
    }
  }
  return null;
}

/** Plain text: emphasis markers and link syntax are dropped, so nothing but text reaches the page. */
const plain = (text: string): string =>
  text
    .replace(/\*\*|__/g, "")
    .replace(/\[([^[\]]+)\]\([^()]*\)/g, "$1")
    .trim();

const HEADING = /^(#{1,6})\s+(.*)$/;
const LIST_ITEM = /^[-*•]\s+/;
/** A clause that carries its own number ("3.", "3.2"): it starts a paragraph and keeps the number other clauses name. */
const CLAUSE = /^(?:\d{1,3}[.)]|\d{1,3}(?:\.\d{1,3})+[.)]?)\s/;

/** A block while its lines are read. */
type Draft =
  | { kind: "heading"; level: number; text: string }
  | { kind: "paragraph"; lines: string[] }
  | { kind: "list"; items: string[] }
  | { kind: "table"; rows: string[][] };

const isBreak = (line: string): boolean => line === "" || line === "---" || line.startsWith("<");

/** The line under a table's column names: "|---|:---:|". */
const isRuler = (line: string): boolean => /^\|[\s|:-]+$/.test(line) && line.includes("-");

const cellsOf = (line: string): string[] =>
  line
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());

/** What a line begins when it stands alone. */
function begins(line: string): Draft {
  const heading = HEADING.exec(line);
  if (heading !== null) {
    return { kind: "heading", level: heading[1]?.length ?? 1, text: heading[2] ?? "" };
  }
  if (LIST_ITEM.test(line)) {
    return { kind: "list", items: [line.replace(LIST_ITEM, "")] };
  }
  return line.startsWith("|")
    ? { kind: "table", rows: [cellsOf(line)] }
    : { kind: "paragraph", lines: [line] };
}

/** The next item, or an indented line: the rest of the item above it. */
function joinsList(items: string[], next: Draft, indented: boolean): boolean {
  if (next.kind === "list") {
    items.push(...next.items);
    return true;
  }
  if (next.kind !== "paragraph" || !indented) return false;
  items.push([items.pop(), ...next.lines].join(" "));
  return true;
}

function joinsTable(rows: string[][], next: Draft, line: string): boolean {
  if (next.kind !== "table") return false;
  if (!isRuler(line)) rows.push(...next.rows);
  return true;
}

function joinsParagraph(lines: string[], next: Draft, line: string): boolean {
  if (next.kind !== "paragraph" || CLAUSE.test(line)) return false;
  lines.push(...next.lines);
  return true;
}

/** Adds a line to the block before it when it goes on there: a wrapped line, the next item, the next row. */
function goesOn(open: Draft, next: Draft, raw: string): boolean {
  switch (open.kind) {
    case "list":
      return joinsList(open.items, next, /^\s/.test(raw));
    case "table":
      return joinsTable(open.rows, next, raw.trim());
    case "paragraph":
      return joinsParagraph(open.lines, next, raw.trim());
    case "heading":
      return false;
  }
}

function finished(draft: Draft): LegalBlock {
  switch (draft.kind) {
    case "heading":
      return { ...draft, text: plain(draft.text) };
    case "paragraph":
      return { kind: "paragraph", text: plain(draft.lines.join(" ")) };
    case "list":
      return { kind: "list", items: draft.items.map(plain) };
    case "table": {
      const [head = [], ...rows] = draft.rows.map((row) => row.map(plain));
      return { kind: "table", head, rows };
    }
  }
}

/**
 * Turns the small markdown an admin publishes (FR-1781) into headings, paragraphs, lists and tables. No HTML from the
 * text is ever rendered.
 */
export function legalBlocks(text: string): LegalBlock[] {
  const drafts: Draft[] = [];
  let open: Draft | undefined;
  for (const raw of text.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trim();
    if (isBreak(line)) {
      // Items with an empty line between them are still one list.
      open = open?.kind === "list" && line === "" ? open : undefined;
      continue;
    }
    const next = begins(line);
    if (open === undefined || !goesOn(open, next, raw)) {
      drafts.push(next);
      open = next;
    }
  }
  return drafts.map(finished);
}

const levelOf = (block: LegalBlock): number =>
  block.kind === "heading" ? block.level : Number.POSITIVE_INFINITY;

/** The text without its own title: the page's heading already names the document. */
function withoutTitle(blocks: readonly LegalBlock[]): readonly LegalBlock[] {
  const [first, ...rest] = blocks;
  return first?.kind === "heading" && rest.every((block) => levelOf(block) > first.level)
    ? rest
    : blocks;
}

/** The parts of a published text: its highest headings are the sections, a deeper one stays inside its section. */
export function legalParts(text: string): LegalParts {
  const blocks = withoutTitle(legalBlocks(text));
  const top = Math.min(...blocks.map(levelOf));
  const lead: LegalBlock[] = [];
  const sections: { id: string; title: string; blocks: LegalBlock[] }[] = [];
  for (const block of blocks) {
    if (block.kind === "heading" && block.level === top) {
      sections.push({ id: `part-${sections.length + 1}`, title: block.text, blocks: [] });
    } else {
      (sections.at(-1)?.blocks ?? lead).push(block);
    }
  }
  return { lead, sections };
}
