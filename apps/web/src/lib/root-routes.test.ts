import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/*
 * The addresses outside `app/[lang]` (robots, sitemap, manifest, the store files, the API's door). The build writes such
 * an answer once and for all unless its file says otherwise, and the server's settings do not exist then: a file that
 * reads them stops the build of the whole web app.
 */

const APP = join(import.meta.dirname, "..", "app");

const routes = globSync(["*.ts", "**/route.ts"], { cwd: APP }).map((file) => ({
  file,
  source: readFileSync(join(APP, file), "utf8"),
}));

const needsSettings = routes.filter(({ source }) => source.includes("webConfig("));

describe("the addresses outside the languages", () => {
  it("finds the files that answer them", () => {
    expect(routes.map(({ file }) => file)).toEqual(
      expect.arrayContaining(["manifest.ts", "robots.ts", "sitemap.ts"]),
    );
    expect(needsSettings.length).toBeGreaterThan(0);
  });

  it.each(needsSettings)(
    "$file reads the settings, so it answers while the server runs",
    ({ source }) => {
      expect(source).toContain('export const dynamic = "force-dynamic";');
    },
  );
});
