import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EXTERNAL, ROOT } from "./local.mjs";

describe("the load test's own build of the API", () => {
  it("leaves out every package the API's build leaves out", () => {
    // Forgetting one broke the load test when photos brought sharp: the bundle no longer started.
    const { scripts } = JSON.parse(
      readFileSync(join(ROOT, "apps", "api", "package.json"), "utf8"),
    ) as { scripts: { build: string } };
    const leftOut = [...scripts.build.matchAll(/--external:(\S+)/g)].map(([, name]) => name);
    expect(leftOut).toContain("sharp");
    expect(EXTERNAL).toEqual(expect.arrayContaining(leftOut));
  });
});
