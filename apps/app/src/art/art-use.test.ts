import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const APP = join(import.meta.dirname, "../..");
const TRAIL = join(APP, "assets/trail");
const REGISTRY = "src/art/registry.ts";
const PICTURE = /(?:require\(|from\s+)\s*["'][^"']+\.(?:png|webp|jpe?g|gif)["']/gu;

/**
 * Files that still load a picture themselves, and how many. The list only gets shorter: lower a number or take a line
 * out, never add one. When it is empty, `assets/{achievements,avatars,currency,expedition,games,icons,journal}` go too.
 */
const LEFT: Readonly<Record<string, number>> = {
  "src/components/ExpeditionArt.tsx": 44,
};

const sources = ["app", "src"].flatMap((folder) =>
  readdirSync(join(APP, folder), { recursive: true, withFileTypes: true })
    .filter(
      (entry) => entry.isFile() && /\.tsx?$/u.test(entry.name) && !entry.name.includes(".test."),
    )
    .map((entry) => join(entry.parentPath, entry.name)),
);

const loads = () =>
  Object.fromEntries(
    sources.flatMap((file) => {
      const path = relative(APP, file).replaceAll("\\", "/");
      const count = readFileSync(file, "utf8").match(PICTURE)?.length ?? 0;
      return path === REGISTRY || count === 0 ? [] : [[path, count] as const];
    }),
  );

describe("where the app's pictures come from", () => {
  it("only the registry loads a picture file", () => {
    expect(loads()).toEqual(LEFT);
  });

  it("no picture is there twice under two names", () => {
    const names = new Map<string, string[]>();
    for (const file of readdirSync(TRAIL)) {
      const print = createHash("sha256")
        .update(readFileSync(join(TRAIL, file)))
        .digest("hex");
      names.set(print, [...(names.get(print) ?? []), file]);
    }
    expect([...names.values()].filter((files) => files.length > 1)).toEqual([]);
  });
});
