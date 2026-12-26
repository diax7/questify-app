import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

/**
 * Follows the imports of the web's pages, for the tests that must know which code reaches a guest's phone: from the files
 * of `app/[lang]` through `#src/…`, a file beside it and the door of `@questify/shared`, name by name.
 */
const WEB = join(import.meta.dirname, "..");
const SHARED = join(WEB, "../../../packages/shared/src");
const DOOR = join(SHARED, "index.ts");
const PAGES = join(WEB, "app/[lang]");

const sources = new Map<string, string>();

/** A file without its comments: they name texts and files too. */
export function sourceOf(file: string): string {
  const known = sources.get(file);
  if (known !== undefined) {
    return known;
  }
  const source = readFileSync(file, "utf8")
    .replaceAll(/\/\*[\s\S]*?\*\//g, "")
    .replaceAll(/^\s*\/\/.*$/gm, "");
  sources.set(file, source);
  return source;
}

/** Where an address in an import leads, undefined for a package or a style sheet. */
function fileAt(address: string, from: string): string | undefined {
  const root = from.startsWith(SHARED) ? SHARED : WEB;
  const base = address.startsWith("#src/")
    ? join(root, address.slice("#src/".length))
    : join(dirname(from), address);
  return address.startsWith("#src/") || address.startsWith(".")
    ? [base, `${base}.ts`, `${base}.tsx`].find((file) => /\.tsx?$/.test(file) && existsSync(file))
    : undefined;
}

type Import = Readonly<{ names: readonly string[]; address: string }>;

/** The imports of a file that are code, with what each takes; types are gone from a finished build. */
function importsOf(file: string): readonly Import[] {
  const source = sourceOf(file);
  const written = [
    ...source.matchAll(
      /(?:^|\n)\s*(?:import|export)\s+(?!type\b)([^;"]*?)\s*(?:from\s+)?"([^"]+)"/g,
    ),
  ].map(([, taken = "", address = ""]) => ({
    names: (/\{([^}]*)\}/.exec(taken)?.[1] ?? "")
      .split(",")
      .map((name) => name.trim())
      .filter((name) => name !== "" && !name.startsWith("type ")),
    address,
  }));
  const asked = [...source.matchAll(/\bimport\(\s*"([^"]+)"\s*\)/g)].map(([, address = ""]) => ({
    names: [],
    address,
  }));
  return [...written, ...asked];
}

const nameBefore = (name: string): string => name.split(/\s+as\s+/)[0] ?? name;
const nameAfter = (name: string): string => name.split(/\s+as\s+/).at(-1) ?? name;

/** Every name the door of `@questify/shared` hands out, with the file it comes from. */
const behindTheDoor = new Map(
  importsOf(DOOR).flatMap(({ names, address }) =>
    names.map((name) => [nameAfter(name), fileAt(address, DOOR)] as const),
  ),
);

const importedBy = (file: string): readonly string[] =>
  importsOf(file)
    .flatMap(({ names, address }) =>
      address === "@questify/shared"
        ? names.map((name) => behindTheDoor.get(nameBefore(name)))
        : [fileAt(address, file)],
    )
    .filter((found) => found !== undefined);

/** Whoever draws `AllTexts` has the whole table for all that stands inside. */
const hasAllTexts = (file: string): boolean =>
  importsOf(file).some(({ address }) => address === "#src/components/AllTexts.tsx");

/** The pages with their frames, except those that stand in a layout with all texts: what a guest can open. */
function publicEntries(): readonly string[] {
  const files = readdirSync(PAGES, { recursive: true, encoding: "utf8" })
    .filter((file) => /(?:^|\/)(?:page|layout|loading|error|not-found)\.tsx$/.test(file))
    .map((file) => join(PAGES, file));
  const ofTeams = files
    .filter((file) => file.endsWith("/layout.tsx") && hasAllTexts(file))
    .map((file) => `${dirname(file)}/`);
  return files.filter((file) => !ofTeams.some((folder) => file.startsWith(folder)));
}

/** Every file of ours the public pages reach, on the server and in the browser. */
export function publicFiles(): readonly string[] {
  const reached = new Set<string>();
  const next = [...publicEntries()];
  for (let file = next.pop(); file !== undefined; file = next.pop()) {
    if (!reached.has(file) && !hasAllTexts(file)) {
      reached.add(file);
      next.push(...importedBy(file));
    }
  }
  return [...reached];
}

/** Every source file of the web that is part of a build. */
export const webFiles = (): readonly string[] =>
  readdirSync(WEB, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file) && !/\.(?:test|test-data|d)\./.test(file))
    .map((file) => join(WEB, file));

/** A file as an error names it. */
export const nameOf = (file: string): string => relative(join(WEB, "../../.."), file);
