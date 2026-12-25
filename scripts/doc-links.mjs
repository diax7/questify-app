/**
 * Every link between our documents leads to a file that exists, and every decision, question, requirement and task a
 * document names exists. `node scripts/doc-links.mjs` prints what is wrong and ends with 1.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { pathToFileURL } from "node:url";

/** Pages that tell what was said or true once: they are never corrected. */
const PAST = /^docs\/(?:archive\/|INBOX\.md$)/;
const QUESTIONS = [
  "docs/OPEN_QUESTIONS.md",
  "docs/archive/questions-answered.md",
  "docs/archive/questions-open-2026-12.md",
];
const TASKS = ["docs/TASKS.md", "docs/archive/tasks-done.md"];

/**
 * Where each kind of number is defined, and how a definition begins. An early question stands only in the list
 * "Q-004 → ADR-030".
 */
const KINDS = {
  ADR: { pages: ["docs/DECISIONS.md"], defines: /^## (ADR-\d+)\b/gm },
  Q: {
    pages: QUESTIONS,
    defines: /(?:^(?:#+ |\| |- (?:\[.\] )?)\**(?=Q)|\b(?=Q-\d+(?:\/Q-\d+)* →))(Q-\d+[a-z]?)\b/gm,
  },
  FR: { pages: ["docs/SRS.md"], defines: /^\| (FR-\d+[a-z]?) \|/gm },
  NFR: { pages: ["docs/SRS.md"], defines: /^\| (NFR-\d+) \|/gm },
  T: { pages: TASKS, defines: /^\s*- \[.\] \**(T-\d+[a-z]?\d*)\b/gm },
};

const NAMED = /(?<![\w-])(ADR|NFR|FR|Q|T)-\d+[a-z]?\d*(?![\w])/g;
/** The questions page says which number comes next. */
const NEXT_FREE = /Next free ID: Q-\d+/;
const LINK = /\[(?:[^\]\\]|\\.)*\]\(([^()\s]+)(?:\s+"[^"]*")?\)/g;
const FENCE = /^\s*(?:```|~~~)/;

/** The numbers our documents define, as one set. */
export function definedIn(pages) {
  const defined = new Set();
  for (const { pages: from, defines } of Object.values(KINDS)) {
    for (const page of from) {
      for (const [, id] of (pages.get(page) ?? "").matchAll(defines)) defined.add(id);
    }
  }
  return defined;
}

/** A page's lines with their numbers. Inside a code block nothing is a link or a reference. */
function* linesOf(text) {
  let fenced = false;
  for (const [index, line] of text.split("\n").entries()) {
    if (FENCE.test(line)) fenced = !fenced;
    else if (!fenced) yield { number: index + 1, line };
  }
}

/** The file a link leads to, from the top of the repository; null for a web page or a place on the same page. */
export function targetOf(page, href) {
  if (/^[a-z][a-z+.-]*:/i.test(href) || href.startsWith("#")) return null;
  const path = decodeURI(href.replace(/[#?].*$/, ""));
  return path.startsWith("/") ? path.slice(1) : posix.join(posix.dirname(page), path);
}

const brokenLinks = (page, line, exists) =>
  [...line.replace(/`[^`]*`(?!\])/g, "").matchAll(LINK)]
    .map(([, href]) => ({ href, target: targetOf(page, href) }))
    .filter(({ target }) => target !== null && !exists(target))
    .map(({ href }) => `leads nowhere: ${href}`);

const unknownNumbers = (line, defined) =>
  [...new Set([...line.replace(NEXT_FREE, "").matchAll(NAMED)].map(([id]) => id))]
    .filter((id) => !defined.has(id))
    .map((id) => `does not exist: ${id}`);

/** What is wrong in the pages (path from the top of the repository to text), in their order. */
export function findProblems(pages, exists) {
  const defined = definedIn(pages);
  const problems = [];
  for (const [page, text] of pages) {
    if (PAST.test(page)) continue;
    for (const { number, line } of linesOf(text)) {
      const wrong = [...brokenLinks(page, line, exists), ...unknownNumbers(line, defined)];
      for (const what of wrong) problems.push(`${page}:${number} ${what}`);
    }
  }
  return problems;
}

/** All pages under `docs`, and the ones at the top of the repository. */
export function readPages(root) {
  const inDocs = readdirSync(join(root, "docs"), { recursive: true }).map((path) =>
    posix.join("docs", path.replaceAll("\\", "/")),
  );
  const names = [...readdirSync(root), ...inDocs].filter((path) => path.endsWith(".md"));
  return new Map(names.toSorted().map((name) => [name, readFileSync(join(root, name), "utf8")]));
}

function main() {
  const root = dirname(import.meta.dirname);
  const pages = readPages(root);
  const problems = findProblems(pages, (path) => existsSync(join(root, path)));
  for (const problem of problems) process.stderr.write(`${problem}\n`);
  process.stdout.write(`${pages.size} pages, ${problems.length} problems\n`);
  process.exitCode = problems.length === 0 ? 0 : 1;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href)
  main();
