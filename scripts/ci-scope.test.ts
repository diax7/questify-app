import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AREAS,
  LAYOUT_SPECS,
  MAX_AREA_SPECS,
  NIGHTLY_SPECS,
  changedMessageKeys,
  importersIn,
  needsAlertChecks,
  needsMonitoringValidation,
  planBrowserSpecs,
  scopeOutput,
} from "./ci-scope.mjs";
import { PROMETHEUS_IMAGE, parseArguments, promtoolRuns } from "./check-alerts.mjs";

const ROOT = join(import.meta.dirname, "..");
const E2E_DIR = join(ROOT, "apps", "web", "e2e");
const SOURCES = new Map(
  readdirSync(E2E_DIR)
    .filter((name) => name.endsWith(".ts"))
    .map((name) => [name.slice(0, -".ts".length), readFileSync(join(E2E_DIR, name), "utf8")]),
);
const noImporters = () => [] as string[];
const importersOf = (helper: string) => importersIn(SOURCES, helper);
const entry = (key: string, en: string) =>
  `  "${key}": {\n    ar: "عربي",\n    en: "${en}",\n  },\n`;
const messagesFile = (...entries: string[]) =>
  `export const MESSAGES = {\n${entries.join("")}} as const;\n`;
const I18N = "packages/shared/src/i18n";

const scopeLines = (files: string[]) =>
  scopeOutput({ files, additive: new Set<string>() }, "base", ROOT).lines;

function plan(files: string[], context: Record<string, unknown> = {}) {
  return planBrowserSpecs(files, {
    messageKeys: [],
    additive: new Set<string>(),
    importersOf: noImporters,
    ...context,
  });
}

describe("the area table", () => {
  const specStems = readdirSync(E2E_DIR)
    .filter((name) => name.endsWith(".spec.ts"))
    .map((name) => name.slice(0, -".spec.ts".length));
  const named = new Set([
    ...LAYOUT_SPECS,
    ...NIGHTLY_SPECS,
    ...AREAS.flatMap(([, specs]: [RegExp, string[]]) => specs),
  ]);

  it("names every browser spec, so a new spec cannot be left out of a scoped run", () => {
    expect(specStems.filter((stem) => !named.has(stem))).toEqual([]);
  });

  it("names only specs that exist", () => {
    expect([...named].filter((stem) => !specStems.includes(stem))).toEqual([]);
  });
});

describe("planBrowserSpecs", () => {
  it("runs the layout check and the specs of the changed area for a panel and its text", () => {
    const result = plan(
      [
        "apps/web/src/components/AnnouncementParts.tsx",
        "apps/web/src/lib/announcements.ts",
        "apps/api/src/announcements/routes.ts",
      ],
      { messageKeys: [] },
    );

    expect(result).toEqual({
      all: false,
      specs: [...LAYOUT_SPECS, "announcements"],
    });
  });

  it("runs the specs of the three Design pages for what they share, their one draft and their one phone", () => {
    for (const file of [
      "apps/web/src/components/design/HomeOrder.tsx",
      "apps/web/src/lib/design-draft.ts",
      "apps/web/src/app/[lang]/organizers/[organizerId]/events/[eventId]/(design)/texts/page.tsx",
    ]) {
      const { specs } = plan([file]);
      expect(specs, file).toEqual(
        expect.arrayContaining(["branding", "layout-editor", "texts", "terms"]),
      );
    }
  });

  it("runs the layout editor's spec for the editors of what an organizer writes", () => {
    for (const file of ["InfoContentEditor.tsx", "PageEditor.tsx", "EntryList.tsx"]) {
      const result = plan([`apps/web/src/components/${file}`]);
      expect(result.specs, file).toContain("layout-editor");
    }
    expect(plan(["apps/web/src/lib/texts-editor.ts"]).specs).toContain("texts");
  });

  it("runs the live phone's own spec for its frame, what it is told and the policy that locks it in", () => {
    for (const file of [
      "apps/web/src/components/phone/PhoneFrame.tsx",
      "apps/web/src/lib/phone-line.ts",
      "packages/shared/src/preview/messages.ts",
      "apps/web/src/lib/security-headers.ts",
    ]) {
      expect(plan([file]).specs, file).toContain("preview");
    }
  });

  it("runs the names spec for the join setup page and its helpers, and for the shared name rules (T-615)", () => {
    for (const file of [
      "apps/web/src/components/joining/RuleDrawers.tsx",
      "apps/web/src/lib/joining.ts",
      "packages/shared/src/join/names.ts",
      "apps/api/src/join/names.ts",
    ]) {
      expect(plan([file]).specs, file).toContain("names");
    }
  });

  it("runs the specs of every page that shares a folder's rows, drawers and forms", () => {
    for (const [file, specs] of [
      ["inbox/use-answered.ts", ["inbox", "help-desk", "submissions", "flags", "join-requests"]],
      ["players/GiveDrawer.tsx", ["players", "awards"]],
      ["run/RoomQuests.tsx", ["control-room"]],
      ["onsite/InviteDrawer.tsx", ["operators", "operator-activity"]],
      ["joining/LimitDrawer.tsx", ["audience", "names", "setup"]],
      ["overview/WrapUp.tsx", ["event-day", "events"]],
      ["quests/AnswersDrawer.tsx", ["quests", "survey-results"]],
      ["quests/TagsDrawer.tsx", ["quests", "nfc-tags"]],
    ] as const) {
      expect(plan([`apps/web/src/components/${file}`]).specs, file).toEqual(
        expect.arrayContaining([...specs]),
      );
    }
  });

  it("does not take a request for a quest", () => {
    expect(plan(["apps/web/src/lib/join-requests.ts"]).specs).not.toContain("quests");
    expect(plan(["apps/web/src/components/quests/QuestFields.tsx"]).specs).toContain("quests");
  });

  it("runs the specs named by each changed area, once each, sorted", () => {
    const result = plan([
      "apps/web/src/components/StreakPanel.tsx",
      "apps/web/src/components/souvenirs/SouvenirDrawer.tsx",
      "apps/web/src/components/souvenirs/SouvenirRow.tsx",
    ]);

    expect(result).toEqual({ all: false, specs: [...LAYOUT_SPECS, "souvenirs", "streak"] });
  });

  it("runs the player web build's specs for a change to the app, its export script or the web image (T-803 P3)", () => {
    for (const file of [
      "apps/app/src/event/QuestSheet.tsx",
      "apps/app/app.json",
      "apps/app/metro.config.js",
      "scripts/build-play.mjs",
      "Dockerfile.web",
    ]) {
      expect(plan([file]), file).toEqual({
        all: false,
        specs: [...LAYOUT_SPECS, "play-web", "player-session"],
      });
    }
  });

  it("starts the browser run and the web build for an app change, and for nothing else outside the web app", () => {
    expect(scopeLines(["apps/app/src/platform/capabilities.ts"])).toMatch(
      /^web=true\ne2e=true\nspecs=/u,
    );
    expect(scopeLines(["apps/app/src/platform/capabilities.test.ts"])).toBe(
      "web=false\ne2e=false\nspecs=\n",
    );
    expect(scopeLines(["docs/TASKS.md"])).toBe("web=false\ne2e=false\nspecs=\n");
  });

  it("runs a changed spec by itself", () => {
    expect(plan(["apps/web/e2e/modal.spec.ts"])).toEqual({
      all: false,
      specs: [...LAYOUT_SPECS, "modal"],
    });
  });

  it("runs only the layout check for a change the specs do not read", () => {
    const result = plan([
      "apps/api/migrations/0090_new_table.sql",
      "apps/web/public/brand/icon.png",
      "apps/api/src/home/routes.ts",
      "apps/web/e2e/pages/build.ts",
    ]);

    expect(result).toEqual({ all: false, specs: [...LAYOUT_SPECS] });
  });

  it("leaves the nightly specs to the full check, even when their own file changes", () => {
    const result = plan(["apps/web/e2e/a11y.spec.ts", "apps/web/src/components/StreakPanel.tsx"]);

    expect(result).toEqual({ all: false, specs: [...LAYOUT_SPECS, "streak"] });
    expect(NIGHTLY_SPECS).toEqual(["a11y"]);
  });

  it.each([
    ["the shared interface kit", "apps/web/src/ui/Button.tsx"],
    ["a stylesheet of the kit", "apps/web/src/ui/form.module.css"],
    ["the global stylesheet", "apps/web/src/app/globals.css"],
    ["a layout", "apps/web/src/app/[lang]/console/layout.tsx"],
    ["a part of an event's pages", "apps/web/src/components/organizer/FormDrawer.tsx"],
    ["the Playwright config", "apps/web/playwright.config.ts"],
    ["the web package", "apps/web/package.json"],
    ["the lockfile", "pnpm-lock.yaml"],
    ["a workflow", ".github/workflows/ci.yml"],
    ["this script", "scripts/ci-scope.mjs"],
    ["the API's composition root", "apps/api/src/config.ts"],
    ["the sign-in code", "apps/api/src/auth/session.ts"],
    ["the database layer", "apps/api/src/db/pool.ts"],
    ["the e2e server", "apps/api/test/e2e-server.ts"],
    ["a component no area names", "apps/web/src/components/ConfirmDialog.tsx"],
    ["a shared package file", "packages/shared/src/errors.ts"],
  ])("runs the whole suite for %s", (_name, file) => {
    expect(plan([file, "apps/web/src/components/StreakPanel.tsx"])).toEqual({
      all: true,
      reason: expect.stringContaining(file),
    });
  });

  it("runs the whole suite when the changed areas need more specs than the cap", () => {
    const wide = plan([
      "apps/web/src/components/quests/QuestFields.tsx",
      "apps/web/src/components/ConsoleShell.tsx",
      "apps/web/src/components/souvenirs/SouvenirDrawer.tsx",
      "apps/web/src/components/StreakPanel.tsx",
      "apps/web/src/components/team/TeamPage.tsx",
      "apps/web/src/components/TermsScope.tsx",
    ]);

    expect(wide).toEqual({ all: true, reason: "25 specs across the changed areas" });
    expect(MAX_AREA_SPECS).toBe(20);
  });

  it("does not start a browser run for a unit test file", () => {
    const output = scopeOutput(
      { files: ["apps/api/src/announcements/store.test.ts"], additive: new Set<string>() },
      "base",
      ROOT,
    );

    expect(output.lines).toBe("web=false\ne2e=false\nspecs=\n");
  });

  it("lets lines be added to the files that only list routes, errors and exports", () => {
    const files = [
      "apps/api/src/app.ts",
      "apps/api/src/auth/http-errors.ts",
      "packages/shared/src/index.ts",
      "apps/api/src/announcements/routes.ts",
    ];

    expect(plan(files, { additive: new Set(files) })).toEqual({
      all: false,
      specs: [...LAYOUT_SPECS, "announcements"],
    });
    expect(plan(files, { additive: new Set(files.slice(1)) })).toEqual({
      all: true,
      reason: "apps/api/src/app.ts was edited, not only added to",
    });
  });

  it("runs the specs that import a changed e2e helper, through other helpers too", () => {
    const layoutHelper = plan(["apps/web/e2e/layout.ts"], { importersOf });
    expect(layoutHelper).toEqual({
      all: false,
      specs: [
        ...LAYOUT_SPECS,
        "analytics",
        "event-day",
        "navigation",
        "operator-activity",
        "prizes",
        "public-pages",
      ],
    });

    expect(plan(["apps/web/e2e/builder.ts"], { importersOf })).toEqual({
      all: true,
      reason: expect.stringMatching(/^\d+ specs across the changed areas$/),
    });
  });
});

describe("the shipped texts", () => {
  it("lists changed and removed keys, and not new ones", () => {
    const before = messagesFile(
      entry("finale.title", "Finale"),
      entry("nav.home", "Home"),
      entry("a.b", "Old"),
    );
    const after = messagesFile(
      entry("finale.title", "The finale"),
      entry("a.b", "Old"),
      entry("new.key", "New"),
    );

    expect(changedMessageKeys(before, after)).toEqual(["finale.title", "nav.home"]);
  });

  it("sees a change on a line below the key", () => {
    const before = messagesFile(entry("quests.title", "Quests"));
    const after = messagesFile(entry("quests.title", "Challenges"));

    expect(changedMessageKeys(before, after)).toEqual(["quests.title"]);
  });

  it("sees no change in a text that only moved to another file, or in a comment", () => {
    const finale = entry("finale.title", "Finale");
    const home = entry("nav.home", "Home");
    const before = messagesFile(finale, "  // the menu (T-401)\n", home);
    const after = [messagesFile(home), messagesFile("  // the last hour\n", finale)].join("\n");

    expect(changedMessageKeys(before, after)).toEqual([]);
  });

  const files = ["messages", "app", "pages"].map((name) => `${I18N}/${name}.ts`);

  it.each(files)("runs the specs of the area whose text changed (%s)", (file) => {
    expect(plan([file], { messageKeys: ["finale.title"] })).toEqual({
      all: false,
      specs: [...LAYOUT_SPECS, "finale"],
    });
  });

  it.each(files)("runs only the layout check when keys were only added (%s)", (file) => {
    expect(plan([file], { messageKeys: [] })).toEqual({ all: false, specs: [...LAYOUT_SPECS] });
  });

  it.each(files)("runs everything for a text of no area, or an unknown change (%s)", (file) => {
    expect(plan([file], { messageKeys: ["common.save"] })).toEqual({
      all: true,
      reason: 'the shared text "common.save" changed',
    });
    expect(plan([file], { messageKeys: undefined }).all).toBe(true);
  });
});

describe("scopeOutput", () => {
  it("runs everything when the changed files are unknown", () => {
    expect(scopeOutput(undefined, "", ROOT)).toEqual({
      lines: "web=true\ne2e=true\nspecs=all\n",
      reason: "all browser specs: the changed files are unknown",
    });
  });

  it("lists the specs as paths from apps/web, and builds the web app for a web change", () => {
    const output = scopeOutput(
      { files: ["apps/web/src/components/StreakPanel.tsx"], additive: new Set<string>() },
      "base",
      ROOT,
    );

    expect(output.lines).toBe(
      "web=true\ne2e=true\nspecs=e2e/layout.spec.ts e2e/layout-check.spec.ts e2e/streak.spec.ts\n",
    );
  });

  it("builds nothing for a docs-only change", () => {
    const output = scopeOutput(
      { files: ["docs/RUNBOOK.md"], additive: new Set<string>() },
      "base",
      ROOT,
    );

    expect(output.lines).toBe("web=false\ne2e=false\nspecs=\n");
  });

  it("skips a spec that was deleted", () => {
    const output = scopeOutput(
      { files: ["apps/web/e2e/gone.spec.ts"], additive: new Set<string>() },
      "base",
      ROOT,
    );

    expect(output.lines).toBe(
      "web=true\ne2e=true\nspecs=e2e/layout.spec.ts e2e/layout-check.spec.ts\n",
    );
  });
});

const IDENTITY = [
  "-c",
  "user.name=t",
  "-c",
  "user.email=t@example.test",
  "-c",
  "core.autocrlf=false",
];
const git = (repo: string, ...args: string[]) =>
  execFileSync("git", [...IDENTITY, ...args], { cwd: repo, encoding: "utf8" });
const write = (repo: string, path: string, text: string) => {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), text);
};
const run = (repo: string, base: string) =>
  execFileSync("node", [join(ROOT, "scripts", "ci-scope.mjs"), base], {
    cwd: repo,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });

describe("the command", () => {
  it("reads the diff: added lines to a wiring file ride along, an edited line runs everything", () => {
    const repo = mkdtempSync(join(tmpdir(), "ci-scope-"));
    try {
      git(repo, "init", "--quiet");
      write(repo, "apps/api/src/app.ts", "one\ntwo\n");
      write(repo, "apps/web/src/components/StreakPanel.tsx", "a\n");
      git(repo, "add", ".");
      git(repo, "commit", "--quiet", "-m", "start");
      const base = git(repo, "rev-parse", "HEAD").trim();

      write(repo, "apps/api/src/app.ts", "one\ntwo\nthree\n");
      write(repo, "apps/web/src/components/StreakPanel.tsx", "b\n");
      git(repo, "commit", "--quiet", "-am", "added");
      expect(run(repo, base)).toBe(
        "web=true\ne2e=true\nspecs=e2e/layout.spec.ts e2e/layout-check.spec.ts e2e/streak.spec.ts\nmonitoring=false\n",
      );

      write(repo, "apps/api/src/app.ts", "uno\ntwo\nthree\n");
      git(repo, "commit", "--quiet", "-am", "edited");
      expect(run(repo, base)).toBe("web=true\ne2e=true\nspecs=all\nmonitoring=false\n");
      expect(run(repo, "")).toBe("web=true\ne2e=true\nspecs=all\nmonitoring=true\n");

      write(repo, "ops/monitoring/stack/Dockerfile", "FROM scratch\n");
      git(repo, "add", ".");
      git(repo, "commit", "--quiet", "-m", "monitoring");
      expect(run(repo, base)).toMatch(/\nmonitoring=true\n$/);
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });
});

const specsOf = (output: string) => /^specs=(.*)$/m.exec(output)?.[1];

describe("the command, over a change of texts", () => {
  const LAYOUT = "e2e/layout.spec.ts e2e/layout-check.spec.ts";

  it("compares the one file of before with the lists it was split into, then list with list", () => {
    const repo = mkdtempSync(join(tmpdir(), "ci-scope-"));
    const save = (message: string) => {
      git(repo, "add", ".");
      git(repo, "commit", "--quiet", "-m", message);
      return git(repo, "rev-parse", "HEAD").trim();
    };
    try {
      git(repo, "init", "--quiet");
      write(repo, "README.md", "no texts yet\n");
      const empty = save("start");
      const finale = entry("finale.title", "Finale");
      write(repo, `${I18N}/messages.ts`, messagesFile(finale, entry("nav.home", "Home")));
      const whole = save("one file");
      expect(specsOf(run(repo, empty))).toBe("all");

      write(repo, `${I18N}/messages.ts`, "export const MESSAGES = { ...APP, ...PAGES };\n");
      write(repo, `${I18N}/app.ts`, messagesFile(entry("nav.home", "Home")));
      write(repo, `${I18N}/pages.ts`, messagesFile(finale));
      const split = save("split");
      expect(specsOf(run(repo, whole))).toBe(LAYOUT);

      write(repo, `${I18N}/pages.ts`, messagesFile(entry("finale.title", "The finale")));
      save("reworded");
      expect(specsOf(run(repo, split))).toBe(`${LAYOUT} e2e/finale.spec.ts`);
      expect(specsOf(run(repo, whole))).toBe(`${LAYOUT} e2e/finale.spec.ts`);

      write(repo, `${I18N}/app.ts`, messagesFile());
      save("removed");
      expect(specsOf(run(repo, split))).toMatch(/e2e\/navigation\.spec\.ts/);
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });
});

describe("needsMonitoringValidation", () => {
  it("runs when the monitoring app or the rules it copies change, or the files are unknown", () => {
    expect(needsMonitoringValidation(["ops/monitoring/stack/Dockerfile"])).toBe(true);
    expect(needsMonitoringValidation(["docs/SLO.md", "ops/alerts/questify.rules.yml"])).toBe(true);
    expect(needsMonitoringValidation(undefined)).toBe(true);
  });

  it("skips any other change", () => {
    expect(needsMonitoringValidation([])).toBe(false);
    expect(needsMonitoringValidation(["ops/alerts/questify.rules.test.yml"])).toBe(true);
    expect(needsMonitoringValidation(["apps/api/src/telemetry/alerts.ts"])).toBe(false);
  });
});

describe("needsAlertChecks", () => {
  it("runs promtool when the rules, their tests or the monitoring stack change", () => {
    expect(needsAlertChecks(["ops/alerts/questify.rules.yml"])).toBe(true);
    expect(needsAlertChecks(["docs/SLO.md", "ops/alerts/questify.rules.test.yml"])).toBe(true);
    expect(needsAlertChecks(["ops/monitoring/stack/questify.rules.yml"])).toBe(true);
  });

  it("skips promtool for any other change, and runs it when the changed files are unknown", () => {
    expect(needsAlertChecks(["apps/api/src/telemetry/alerts.ts", "docs/RUNBOOK.md"])).toBe(false);
    expect(needsAlertChecks(["ops/alertsx/notes.md"])).toBe(false);
    expect(needsAlertChecks([])).toBe(false);
    expect(needsAlertChecks(undefined)).toBe(true);
  });
});

describe("parseArguments", () => {
  it("scopes by the base: the argument, else CI_SCOPE_BASE, else origin/main", () => {
    expect(parseArguments(["abc123"], { CI_SCOPE_BASE: "def456" })).toEqual({
      always: false,
      base: "abc123",
    });
    expect(parseArguments([], { CI_SCOPE_BASE: "def456" })).toEqual({
      always: false,
      base: "def456",
    });
    expect(parseArguments([], {})).toEqual({ always: false, base: "origin/main" });
  });

  it("--always runs the checks whatever changed, wherever it stands among the arguments", () => {
    expect(parseArguments(["--always"], {})).toEqual({ always: true, base: "origin/main" });
    expect(parseArguments(["abc123", "--always"], {})).toEqual({ always: true, base: "abc123" });
    expect(parseArguments(["--always", "abc123"], {})).toEqual({ always: true, base: "abc123" });
  });
});

describe("promtoolRuns", () => {
  it("checks and tests the rules in the image the monitoring stack pins, with the folder read-only", () => {
    const dockerfile = readFileSync(join(ROOT, "ops", "monitoring", "stack", "Dockerfile"), "utf8");
    expect(dockerfile).toContain(`FROM ${PROMETHEUS_IMAGE} AS prometheus`);
    const runs = promtoolRuns("/repo/ops/alerts");
    expect(runs.map((args) => args.slice(-3).join(" "))).toEqual([
      "check rules /rules/questify.rules.yml",
      "test rules /rules/questify.rules.test.yml",
    ]);
    expect(runs[0]).toContain("/repo/ops/alerts:/rules:ro");
  });
});
