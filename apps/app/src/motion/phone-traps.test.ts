import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const SOURCE = join(import.meta.dirname, "..");
const read = (name: string) => readFileSync(join(SOURCE, name), "utf8");
const files = readdirSync(SOURCE, { recursive: true, encoding: "utf8" }).filter(
  (name) => /\.tsx?$/u.test(name) && !/\.(web|test)\.tsx?$/u.test(name),
);

// What only an Android phone does, so no check in a browser finds it.

it("hears the last step of every scroll: above 16 Android may drop it", () => {
  const throttles = files.flatMap((name) =>
    [...read(name).matchAll(/scrollEventThrottle[=:]\s*\{?(\d+)/gu)].map((found) => ({
      name,
      every: Number(found[1]),
    })),
  );
  expect(throttles.length).toBeGreaterThan(4);
  expect(throttles.filter(({ every }) => every > 16)).toEqual([]);
});

it("lets the night fall over the town as one picture, not layer by layer", () => {
  expect(read("event/Town.tsx")).toMatch(
    /needsOffscreenAlphaCompositing\s+style=\{\[[^\]]*opacity: night/u,
  );
});
