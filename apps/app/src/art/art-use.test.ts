import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const APP = join(import.meta.dirname, "../..");
const TRAIL = join(APP, "assets/trail");
const REGISTRY = "src/art/registry.ts";
const PICTURE = /(?:require\(|from\s+)\s*["'][^"']+\.(?:png|webp|jpe?g|gif)["']/u;

const sources = ["app", "src"].flatMap((folder) =>
  readdirSync(join(APP, folder), { recursive: true, withFileTypes: true })
    .filter(
      (entry) => entry.isFile() && /\.tsx?$/u.test(entry.name) && !entry.name.includes(".test."),
    )
    .map((entry) => join(entry.parentPath, entry.name)),
);

const loads = () =>
  sources
    .filter((file) => PICTURE.test(readFileSync(file, "utf8")))
    .map((file) => relative(APP, file).replaceAll("\\", "/"));

describe("where the app's pictures come from", () => {
  it("only the registry loads a picture file", () => {
    expect(loads()).toEqual([REGISTRY]);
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
