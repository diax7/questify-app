import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..");

/** The files in which the server is told to draw the page again. */
function redrawing(): readonly string[] {
  return readdirSync(SRC, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && /(?<!\.test)\.tsx?$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((path) => /\brouter\s*\.refresh\(/.test(readFileSync(path, "utf8")))
    .map((path) => relative(SRC, path).replaceAll("\\", "/"));
}

describe("drawing a page again", () => {
  it("is asked for in one place, which looks first whether the server answers", () => {
    expect(
      redrawing(),
      "While the server is away a page that is drawn again becomes an error, and what is typed on it is gone: call `useRefresh()` (`lib/use-refresh.ts`).",
    ).toEqual(["lib/use-refresh.ts"]);
  });
});
