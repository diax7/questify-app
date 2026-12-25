// The unit tests of the kit are Python's own (kit/tests); this runs them with all the others. And the pages the kit sends a
// person to must be there.
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const KIT = import.meta.dirname;
const ROOT = join(KIT, "..", "..");
const DOCS = join(ROOT, "docs");
const { parse } = createRequire(join(ROOT, "apps/api/package.json"))("yaml") as {
  parse: (text: string) => any;
};

describe("the questify command", () => {
  // Real keys, locks and a keeper at work: a minute on an idle machine, five on one that others use too.
  it("passes its own tests", { timeout: 900_000 }, () => {
    const tests = ["discover", "-s", join(KIT, "kit", "tests"), "-t", KIT];
    const done = spawnSync("python3", ["-I", "-B", "-m", "unittest", ...tests], {
      encoding: "utf8",
    });
    expect(done.status, done.stderr).toBe(0);
    expect(Number(/^Ran (\d+) tests/m.exec(done.stderr)?.[1])).toBeGreaterThan(40);
  });

  it("sends people only to pages and headings that are there", () => {
    const said = readdirSync(KIT, { recursive: true, withFileTypes: true })
      .filter((one) => one.isFile() && !/\.(test\.ts|pyc)$/.test(one.name))
      .map((one) => readFileSync(join(one.parentPath, one.name), "utf8"))
      .flatMap((text) => [...text.matchAll(/docs\/([A-Z]+\.md), \\?"([^"\\]+)/g)]);
    expect(said.length).toBeGreaterThan(5);
    for (const [, page, heading] of said) {
      const lines = readFileSync(join(DOCS, page as string), "utf8").split("\n");
      const there = lines.some((line) => /^#+ /.test(line) && line.endsWith(` ${heading}`));
      expect(there, `docs/${page} has no heading "${heading}"`).toBe(true);
    }
  });
});

const packages = (text: string) =>
  [...text.matchAll(/apt-get install -y (?:--no-install-recommends )?(docker.*)/g)].map(
    ([, list]) => list,
  );

describe("the guide", () => {
  const guide = readFileSync(join(DOCS, "SERVER.md"), "utf8");
  it("has a person install the packages the proof was made with", () => {
    const machine = readFileSync(join(KIT, "proof", "machine.Dockerfile"), "utf8");
    expect(packages(machine)).toHaveLength(1);
    expect(packages(guide)).toEqual(packages(machine));
  });

  it("names the versions that are pinned, and the files they are pinned in", () => {
    const table = guide.slice(guide.indexOf("| Program | Today | Written in |"));
    const rows = [...table.matchAll(/^\| ([^|]+) \| ([\d., ]+) \| ([^|]+) \|/gm)];
    expect(rows).toHaveLength(7);
    for (const [, programs, versions, places] of rows) {
      const file = /`([^`]+)`/.exec(places as string)?.[1] as string;
      const text = readFileSync(join(ROOT, file), "utf8");
      for (const version of (versions as string).split(", "))
        expect(text, `${programs} in ${file}`).toContain(version);
    }
  });
});

describe("the workflow that makes the images", () => {
  const text = readFileSync(join(ROOT, ".github", "workflows", "images.yml"), "utf8");
  const workflow = parse(text);

  it("runs for a release tag and nothing else, with no more rights than it needs", () => {
    expect(workflow.on).toEqual({ push: { tags: ["release-*"] } });
    expect(workflow.permissions).toEqual({});
    expect(Object.keys(workflow.jobs)).toEqual(["images"]);
    const rights = { contents: "read", packages: "write", "id-token": "write" };
    expect(workflow.jobs.images.permissions).toEqual(rights);
    expect(text).not.toContain("secrets.");
    const taken = workflow.jobs.images.steps.flatMap((step: { uses?: string }) => step.uses ?? []);
    expect(taken).toEqual([expect.stringMatching(/^actions\/checkout@[0-9a-f]{40}$/)]);
  });

  it("is the one whose signature a server asks for", () => {
    const { run } = workflow.jobs.images.steps.at(-1);
    expect(run).toBe('ops/server/publish "$GITHUB_REF_NAME"');
    const versions = readFileSync(join(KIT, "kit", "versions.py"), "utf8");
    expect(versions).toContain("/.github/workflows/images.yml@refs/tags/");
  });
});
