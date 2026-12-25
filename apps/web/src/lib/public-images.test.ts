import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { AVATARS } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { WEB_ART } from "#src/lib/art-names.ts";
import { SITE_ICONS } from "#src/lib/site-icons.ts";
import {
  APP_SCREENS,
  DASHBOARD_SCREEN,
  SHARED_COVERS,
  SHARED_SITE,
  SITE_PICTURES,
} from "#src/lib/site-pictures.ts";

const WEB = join(import.meta.dirname, "..", "..");
const startsWith =
  (...bytes: readonly number[]) =>
  (file: Buffer): boolean =>
    file.subarray(0, bytes.length).equals(Buffer.from(bytes));
/** How a file of each format begins. */
const FORMATS: Readonly<Record<string, (file: Buffer) => boolean>> = {
  ".png": startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
  ".jpg": startsWith(0xff, 0xd8, 0xff),
  ".webp": (file) =>
    file.subarray(0, 4).toString("latin1") === "RIFF" &&
    file.subarray(8, 12).toString("latin1") === "WEBP",
};

/** Every picture the pages ask for from `public/`, as the address the page uses. */
const PICTURES: readonly string[] = [
  ...Object.values(WEB_ART),
  ...[SITE_PICTURES, SHARED_COVERS, SHARED_SITE, DASHBOARD_SCREEN].flatMap((list) =>
    Object.values<string>(list),
  ),
  ...Object.values(APP_SCREENS).flatMap((screens) => Object.values(screens)),
  ...AVATARS.map((name) => `/avatars/${name}.webp`),
  SITE_ICONS.bookmark,
  SITE_ICONS.homeScreen,
  ...["gate", "oasis", "book", "chest", "coin", "compass", "lantern", "map", "fox", "enamel"].map(
    (item) => `/expedition/v3-${item}.webp`,
  ),
];

/**
 * The files that still name a picture by its address, with how often. A picture comes from `WEB_ART`, where its name is
 * its meaning (`docs/design/LANTERN_TRAIL.md`); these are from before the Lantern Trail. The numbers only go down, and no
 * file joins.
 */
const OLD_ADDRESSES: Readonly<Record<string, number>> = {
  "app/[lang]/sign-in/page.tsx": 1,
  "components/ConsoleSeasons.tsx": 1,
  "components/PasswordStep.tsx": 1,
};

function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      return sourceFiles(path);
    }
    return /\.(?:tsx?|css)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

/** The lists themselves: the pages' pictures, the public site's own, and the icons a browser asks for by itself. */
const LISTS: ReadonlySet<string> = new Set([
  "lib/art-names.ts",
  "lib/site-icons.ts",
  "lib/site-pictures.ts",
]);

/** How often each source file names a picture by its address, the lists aside. */
function addressCounts(): Record<string, number> {
  const source = join(WEB, "src");
  const counts: Record<string, number> = {};
  for (const path of sourceFiles(source)) {
    const file = relative(source, path);
    const found = readFileSync(path, "utf8").match(
      /["'`(]\/(?:art|avatars|brand|expedition|site)\//g,
    );
    if (found !== null && !LISTS.has(file)) counts[file] = found.length;
  }
  return counts;
}

describe("the pictures the pages show", () => {
  // The art is WebP; the tab and home-screen icons stay PNG, which every platform asks for, and what a chat app shows
  // of a shared link is JPEG.
  it.each(PICTURES)("%s is shipped as the format its name says, and has content", (address) => {
    const file = readFileSync(join(WEB, "public", address));
    expect(FORMATS[extname(address)]?.(file)).toBe(true);
    expect(file.length).toBeGreaterThan(1000);
  });

  it("ships the tab icon at the address browsers ask for first", () => {
    expect(statSync(join(WEB, "public", SITE_ICONS.tab)).size).toBeGreaterThan(1000);
  });

  it("takes a picture from `WEB_ART`, never by its address", () => {
    const more = Object.entries(addressCounts()).filter(
      ([file, found]) => found > (OLD_ADDRESSES[file] ?? 0),
    );
    expect(
      more,
      "Use `WEB_ART` (`node scripts/trail-art.mjs --web <name>` gives the web another picture).",
    ).toEqual([]);
  });
});

it.each(["fraunces", "dm", "nk", "ns"])("bundles the local %s face and its license", (name) => {
  const font = readFileSync(join(WEB, "src", "fonts", `${name}.woff2`));
  expect(font.subarray(0, 4).toString("ascii")).toBe("wOF2");
  const license = readFileSync(join(WEB, "public", "fonts", `license-${name}.txt`), "utf8");
  expect(license).toContain("SIL OPEN FONT LICENSE");
});
