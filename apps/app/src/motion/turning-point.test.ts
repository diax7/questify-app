import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { turningPoint } from "#src/motion/turning-point.ts";

const SOURCE = join(import.meta.dirname, "..");

it("keeps the part after the point, on a screen whose width is no round number", () => {
  expect(turningPoint(205.714, 80)).toEqual([205.714, 80, 0]);
  expect(turningPoint("50.5%", "64%")).toEqual(["50.5%", "64%", 0]);
});

it("is the only way a point with a fraction is written: a phone misreads it as text", () => {
  // Two computed lengths in one text, or a fraction in the text itself.
  const misread = /`[^`\n]*\}px \$\{[^`\n]*\}px`|transformOrigin: ["'`][^"'`\n]*\d\.\d/u;
  const files = readdirSync(SOURCE, { recursive: true, encoding: "utf8" }).filter(
    (name) => /\.tsx?$/u.test(name) && !/\.(web|test)\.tsx?$/u.test(name),
  );
  expect(files.length).toBeGreaterThan(300);
  expect(files.filter((name) => misread.test(readFileSync(join(SOURCE, name), "utf8")))).toEqual(
    [],
  );
});
