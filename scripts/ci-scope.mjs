// Decides which heavier CI steps a change needs, from the files it touches (CI budget rules: scope by changed files).
// Prints `web=true|false`, `e2e=true|false`, `specs=` and `monitoring=true|false` lines for $GITHUB_OUTPUT; the reason goes to stderr (ADR-372).
// `specs=all` means the whole browser suite; otherwise a space-separated list of spec files, relative to apps/web.
// Usage: node scripts/ci-scope.mjs <base-ref-or-sha>
// When the base is missing or unknown (first push, force push), everything runs: never skip on doubt.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// The player web build (T-803 P3) is made from apps/app by scripts/build-play.mjs into the web app's public folder, and
// Dockerfile.web builds it into the image: a change to any of them needs the web build and the `/play` browser spec.
const PLAY_BUILD = [/^apps\/app\//, /^scripts\/build-play\.mjs$/, /^Dockerfile\.web$/];
const WEB = [
  /^apps\/web\//,
  ...PLAY_BUILD,
  /^packages\/shared\//,
  /^pnpm-lock\.yaml$/,
  /^\.github\/workflows\//,
  /^scripts\/ci-scope\.mjs$/,
];
// The browser tests boot the whole API in-process, so any API source or migration change can break sign-in.
const E2E = [
  ...WEB,
  /^apps\/api\/src\//,
  /^apps\/api\/migrations\//,
  /^apps\/api\/test\/(e2e-server|support\/(auth-app|big-screen|test-db)\.ts$)/,
];
// A unit test cannot change what ships, so it never starts a build or a browser run.
const TEST_FILE = /\.test\.[cm]?tsx?$/;

/** Always run: the layout check reads every page, so it also proves the API and the web app boot. */
export const LAYOUT_SPECS = ["layout", "layout-check"];
/**
 * Never planned by a scoped push, and skipped by `testIgnore` in apps/web/playwright.config.ts when the "CI" workflow
 * runs everything (`all`): the accessibility sweep reads every page in both languages on desktop and phone, about 5.5
 * minutes on desktop and more on the phone (one worker), which with the rest of its shard passes the 22-minute step
 * limit of a push run. The nightly full check (`full.yml`) runs every spec, this one included. They are named here so the
 * area table below stays complete.
 */
export const NIGHTLY_SPECS = ["a11y"];
/** The browser specs that run the player web build (T-803 P3). */
const PLAY_SPECS = ["play-web", "player-session"];
/** More specs than this is a broad change. */
export const MAX_AREA_SPECS = 20;

/** Code every page depends on: a change here runs the whole browser suite. */
const SHARED = [
  /^\.github\/workflows\//,
  /^pnpm-lock\.yaml$/,
  /^scripts\/ci-scope\.mjs$/,
  /^apps\/web\/(package\.json|playwright\.config\.ts|next\.config\.ts|tsconfig\.json)$/,
  /^apps\/web\/src\/(ui\/|proxy\.ts$|app\/globals\.css$|app\/v1\/)/,
  /^apps\/web\/src\/app\/.*\/(layout|loading|not-found|error)\.tsx$/,
  /^apps\/api\/src\/[^/]+\.ts$/,
  /^apps\/api\/src\/(auth|db|audit|settings|completions|translations)\//,
  /^apps\/api\/test\/(e2e-server|support\/(auth-app|big-screen|test-db)\.ts$)/,
  // The parts an event's pages are put together from: drawers that are forms, lists that grow, reads and changes.
  /^apps\/web\/src\/components\/organizer\/(Awaited|DrawerPart|EventList|EventScope|FormDrawer|NoteDialog|PagePart|use-(change|checked|copy|event-(read|zone)|flip|grown|refusal|stage))\./,
  // The words of an area appear on many pages, so a change there is not one spec's business.
  /^packages\/shared\/src\/i18n\/areas\//,
];
// Files that only list what other files define (routes, error names, exports): lines added here are covered by the
// files that use them; changing or removing a line runs everything.
const WIRING = new Set([
  "apps/api/src/app.ts",
  "apps/api/src/auth/http-errors.ts",
  "packages/shared/src/index.ts",
]);
// Nothing here changes what a browser spec does: only the layout check reads it (a broken image, a migration that
// fails to apply) or the player app uses it.
const LAYOUT_ONLY = [
  /^apps\/api\/migrations\//,
  /^apps\/web\/public\//,
  /^apps\/api\/src\/home\//,
  // The pages the layout check walks, one list a part of the product; the accessibility sweep reads them at night.
  /^apps\/web\/e2e\/pages\//,
];
// The texts outside the areas' files. `messages.ts` held them all until they were split by who reads them (AS-24), so a
// comparison reads the three together: a text that only moved from one to another is no change.
const MESSAGE_FILES = ["messages", "app", "pages"].map(
  (name) => `packages/shared/src/i18n/${name}.ts`,
);
const SPEC_FILE = /^apps\/web\/e2e\/([\w-]+)\.spec\.ts$/;
// A helper the specs import (builder, mail, nav, paths, layout): only the specs that import it, even through another
// helper, are affected. Anything else under apps/web/e2e is treated as shared.
const SUPPORT_FILE = /^apps\/web\/e2e\/([\w-]+)\.ts$/;

/**
 * Which browser specs (file stems under apps/web/e2e) cover each area. A path or a text key that matches a pattern
 * runs those specs. scripts/ci-scope.test.ts fails when a spec is named by no area, so a new spec is added here.
 */
export const AREAS = [
  [
    /guided-?setup|setup-?(wizard|card|steps?|parts|step-?list)|use-setup-wizard|explain-?this|lib\/setup\.|\[eventId\]\/setup\/|api\/src\/setup\//i,
    ["setup"],
  ],
  [/analytics/i, ["analytics"]],
  // The console on its own host (T-810d): the host step, the staff doors' guard and the web settings.
  [/console-?host|staff-guard|lib\/config\.|console-page/i, ["console-host"]],
  [/(?<!feature-?)usage/i, ["console-usage"]],
  [/feature-?usage/i, ["console-feature-usage"]],
  [/translation|text-matrix|leave-guard/i, ["console-translations"]],
  [
    /console-?catalog|catalog-?(routes|templates|achievements|level)|console\/catalog/i,
    ["console-catalog"],
  ],
  [
    /console-?home|questify-?home|home-?layout|banner-?slides?-?editor|console\/home/i,
    ["console-home"],
  ],
  [/console-?intro|intro-?cards|player-?intro|console\/intro/i, ["console-intro"]],
  [
    /console-?(health|numbers|admins|platform)|platform-health|use-console-read|console\/(health|numbers|admins)/i,
    ["console-platform"],
  ],
  [
    /console-?organizers?|console-?oversight|support-?(seat|grant|label)|suspen(d|sion)|staff-admin|organizer-?shell|event-terms/i,
    ["console-organizers"],
  ],
  [
    /console-?legal|legal-?(documents|pending|api|help)|help-?articles|use-organizer-documents|acceptance-?fields|console\/legal|legal\/(routes|organizer-routes|in-force)/i,
    ["console-legal"],
  ],
  [
    /console-?switches|console\/switches|platform-?(switches|tuning)|settings\/tuning/i,
    ["console-switches"],
  ],
  [
    /feature-?layers?|event-?layers|organizer-?(features|overrides?)|save-event-switches|settings\/layers/i,
    ["feature-layers"],
  ],
  [
    /console-?messag|message-?templates?|support-?contact|console\/messages|sms-?parts|\[lang\]\/contact/i,
    ["console-messaging"],
  ],
  [
    /owner-?email|email-?change|console-?owner-?email|team-?alerts?|moderation-?addresses|urgency/i,
    ["console-owner-email", "console-reports"],
  ],
  [
    /console-?notices|console\/notices|platform-?notices|maintenance\/gate|migrations\/\d+_maintenance/i,
    ["console-notices"],
  ],
  [/console-?players?|console\/players/i, ["console-players"]],
  [/console-?word-?lists?|console\/word-lists/i, ["console-word-lists"]],
  [/console-?name-?allow|console\/name-allow|name-allow/i, ["console-name-allow"]],
  [
    /console-?reports?|console\/(reports|flags)|held-?notice|content-?(reports?|holds?)|reports\/routes|console\/moderation/i,
    ["console-reports"],
  ],
  [/change-?sets?|components\/history\/|lib\/event-history/i, ["change-sets"]],
  [
    /use-?confirmation|confirmations/i,
    ["confirmations", "organizers", "maps", "finale", "survey-results", "sign-in"],
  ],
  // The pages of an event that runs. The pages of one folder share its rows, drawers and forms.
  [/components\/inbox\//, ["inbox", "help-desk", "submissions", "flags", "join-requests"]],
  [/components\/players\//, ["players", "awards", "join-requests"]],
  [/components\/run\//, ["control-room", "announcements", "flash-boosts"]],
  // An event's own page, from its first day to the archive, and Home, which shows the same cards.
  [/components\/overview\//, ["event-day", "events", "readiness", "rehearsal"]],
  // What a page offers, and what it does not: its one main action, and nothing the server refuses.
  [/first-?action|read-?only|page-?header|event-?scope|components\/overview\//i, ["offers"]],
  // An open form keeps what is typed while the page reads again, and opens with what the server has.
  [
    /event-?scope|use-?(console-?read|event-?read|pages|draft|unchanged|document|form-save|change|steps|refresh)|post-json|lib\/(behind|step-back)|ui\/address/i,
    ["open-form"],
  ],
  // Which row's drawer is open, and what follows an answer in it, is one rule for the lists of every folder.
  [
    /use-?(opened|answered)/i,
    ["operator-activity", "open-form", "maps", "invitations", "sponsors", "rewards", "community"],
  ],
  // An event run without a mouse: a quest added past the live phone, a request, points, the results.
  [
    /components\/(phone|quests|inbox|players|results)\/|use-?modal|ui\/(list-?row|drawer)|globals\.css/i,
    ["keyboard"],
  ],
  // How people come in is a page of its own and a step of the guided setup.
  [/components\/joining\//, ["audience", "setup"]],
  // What a quest is made of and what came of it: its form, its votes and answers, its tags.
  [/components\/quests\//, ["flash-boosts", "nfc-tags", "survey-results"]],
  [
    /components\/onsite\//,
    ["operators", "operator-activity", "kiosks", "stations", "big-screen", "cheers", "finale"],
  ],
  [/announcement/i, ["announcements"]],
  [/session|agenda/i, ["sessions"]],
  [/(^|[^a-z])maps?([^a-z]|$)|maps?-?(panel|board|editor|pin|view)/i, ["maps"]],
  [/sponsor/i, ["sponsors"]],
  [/quest-?ratings?|questscore|\/ratings\//i, ["survey-results"]],
  [/boost|flash/i, ["flash-boosts", "control-room"]],
  [
    /control(-?room|-?parts)?(\/|\.|$)|useReturnFocus|announcement-?sender|useAnnouncementPress/i,
    ["control-room"],
  ],
  [/modal/i, ["modal"]],
  [/push/i, ["announcements", "invitations", "push-defaults"]],
  [/ranking-?switch/i, ["events"]],
  [/activation/i, ["events", "rehearsal", "souvenirs"]],
  [/(\[lang\]|components)\/account\/|staff-?sessions/, ["delete-account", "password"]],
  [/audience|guests/i, ["audience"]],
  [/exclusion/i, ["players"]],
  [/award/i, ["awards"]],
  [/screen/i, ["big-screen", "finale", "cheers", "stations"]],
  [/cheer/i, ["cheers"]],
  [/finale/i, ["finale"]],
  [/codes/i, ["codes"]],
  [/community/i, ["community"]],
  [/daily|console[-/]?content|word-?list|question-?bank/i, ["console-daily"]],
  [/questify/i, ["console-questify", "console-seasons"]],
  [/season/i, ["console-seasons"]],
  [
    /console-?(shell|event|queue)/i,
    ["console-daily", "console-questify", "console-seasons", "console-tickets", "invitations"],
  ],
  [/ticket|help-?desk/i, ["console-tickets", "help-desk", "inbox"]],
  [/inbox/i, ["inbox"]],
  [/readiness/i, ["readiness"]],
  [/delet(e|ion)/i, ["delete-account"]],
  [/device|kiosk|pairing|\/pair\//i, ["kiosks", "stations", "big-screen"]],
  [
    /events?-?(form|fields|panel|feature|words|card|rules)|\/events\.ts|api\/src\/events\/|events\/new/i,
    ["events", "event-page", "duplicate-event", "event-templates", "confirmations"],
  ],
  [/duplicate-?event|event-?duplicat|copy-?setup/i, ["duplicate-event"]],
  [
    /new-?event|template-?(picker|start)|use-templates|lib\/templates|event-?templates?|shared\/src\/templates/i,
    ["event-templates", "setup"],
  ],
  // An event's look, layout and words share one draft, one phone and one Save, so a change there is a change to all three.
  [
    /\(design\)\/|components\/design\/|lib\/design-|image-?field/i,
    ["branding", "layout-editor", "texts", "terms"],
  ],
  // The live phone in the dashboard: what is told to it, and the policy that locks it in.
  [/preview|components\/phone\/|lib\/phone-|security-headers/i, ["preview", "branding"]],
  [/branding|accent-?(picker|colou?r)|player-?view|event-?feature-?switch/i, ["branding", "texts"]],
  [/event-?texts|texts-?editor/i, ["texts"]],
  [
    /layout-?(editor|item-?list)|event-?layout|home-?content|info-?content|page-?editor|entry-?list|field-?fault|drag-?order/i,
    ["layout-editor", "branding"],
  ],
  [/app\/\[lang\]\/e\//i, ["event-page", "terms"]],
  [/first-?bonus/i, ["first-bonus"]],
  [/flag|moderation/i, ["flags"]],
  [/games?(-?fields)?\b|games\//i, ["games"]],
  [/hint/i, ["hidden-hint"]],
  [/review-?demo|console\/review-demo/i, ["console-review-demo"]],
  [/invit/i, ["invitations"]],
  [/join/i, ["join-requests", "terms", "names", "inbox"]],
  [/name-?display|full-?name|names?-?(editor|preview)/i, ["names"]],
  [/opt-?out/i, ["opt-out"]],
  [/location|coordinates|cities|place-?fields/i, ["location"]],
  [/meet/i, ["meet"]],
  [/nfc/i, ["nfc-tags"]],
  [/operator|briefing/i, ["operators", "operator-activity"]],
  [
    /organizer(?!s\/\[organizerid\]|id\])|\/team\/|lib\/team\.|contact|\(workspace\)/i,
    ["organizers", "navigation"],
  ],
  [/\[eventId\]\/page\.tsx$/, ["events", "rehearsal"]],
  [/\[lang\]\/q\//, ["codes"]],
  [/\[lang\]\/s\//, ["stations"]],
  [/\[lang\]\/t\//, ["nfc-tags"]],
  [/\[lang\]\/i\//, ["invitations"]],
  [/\[lang\]\/op\//, ["operators"]],
  [/passport/i, ["passport"]],
  [/password|forgot|reset/i, ["password", "sign-in"]],
  [/players?(-?panel)?\b|player-?awards/i, ["players"]],
  [/poll|vote/i, ["live-polls", "vote-quiz"]],
  [/prize|results?(-?panel)?\b|shop/i, ["prizes", "shop-window"]],
  [/plays\//i, ["games", "meet", "survey-share", "vote-quiz", "live-polls"]],
  [
    /(?<!re)quest(?!ify)/i,
    [
      "quests",
      "quest-items",
      "live-points",
      "live-polls",
      "vote-quiz",
      "hidden-hint",
      "games",
      "location",
      "meet",
      "first-bonus",
      "passport",
      "survey-share",
    ],
  ],
  [/rehearsal/i, ["rehearsal"]],
  [/reward/i, ["rewards"]],
  [/sign-?(in|up|out)|code-?step/i, ["sign-in", "password", "organizers"]],
  // The player's web session (T-803 P2): the forwarder, its cookie steps and the web config.
  [
    /player-?session|player-?steps|forward(-headers)?\.ts|player-?web|lib\/config/i,
    ["player-session", "player-session-race"],
  ],
  // The player web build's own spec and its page (T-803 P3); the app sources are classified before this table.
  [/play-?web/i, ["play-web"]],
  [/souvenir/i, ["souvenirs"]],
  [/streak/i, ["streak"]],
  [/submission/i, ["submissions"]],
  [/survey/i, ["survey-share", "survey-results"]],
  [/terms|acceptance|accept-?all|legal/i, ["terms", "organizers"]],
  [/nav|language-?switch/i, ["navigation", "organizers"]],
  // The console's own menu, and the groups, places and rows that it shares with the organizer's.
  [/console-?(menu|nav)|menu-?(groups|places|rows)/i, ["console-menu", "navigation"]],
  // A sign-in that ends while a page is open, and the way back to that page.
  [/session-?ended/i, ["session-ended"]],
  // A date and a time as they are typed, and in our words once the field is left.
  [/local-?words|date-?field/i, ["date-field"]],
  // What a page without a sign-in owes a visitor and a search engine: its name, and what may be listed.
  [/page-?metadata|\/(robots|sitemap)\.ts$/i, ["public-pages"]],
];

function specsFor(subject) {
  return AREAS.filter(([pattern]) => pattern.test(subject)).flatMap(([, specs]) => specs);
}

/** Each message key with the lines of its entry, from the text of the message files (a line at column 0 ends the last). */
function messageEntries(text) {
  const entries = new Map();
  let key;
  for (const line of text.split("\n").filter((each) => !/^ {2}\/\//.test(each))) {
    const start = /^ {2}"([^"]+)": /.exec(line);
    key = /^[^ ]/.test(line) ? undefined : (start?.[1] ?? key);
    if (key !== undefined) {
      entries.set(key, entries.has(key) ? `${entries.get(key)}\n${line}` : line);
    }
  }
  return entries;
}

/** Message keys whose text changed or was removed; a new key cannot change a page that does not use it. */
export function changedMessageKeys(before, after) {
  const now = messageEntries(after);
  return [...messageEntries(before)]
    .filter(([key, text]) => now.get(key) !== text)
    .map(([key]) => key);
}

/** The specs that import a support file of apps/web/e2e, directly or through another support file. */
export function importersIn(sources, helper) {
  const specs = new Set();
  const seen = new Set([helper]);
  const queue = [helper];
  while (queue.length > 0) {
    const name = queue.pop();
    for (const [other, text] of sources) {
      if (!seen.has(other) && text.includes(`#e2e/${name}.ts`)) {
        seen.add(other);
        if (other.endsWith(".spec")) {
          specs.add(other.slice(0, -".spec".length));
        } else {
          queue.push(other);
        }
      }
    }
  }
  return [...specs];
}

function classifySupport(file, context) {
  const helper = SUPPORT_FILE.exec(file)?.[1];
  const specs = helper === undefined ? undefined : context.importersOf(helper);
  return specs === undefined ? { full: `${file} is shared code` } : { specs };
}

function classifyMessages(keys) {
  if (keys === undefined) {
    return { full: "the shipped texts could not be compared" };
  }
  const shared = keys.find((key) => specsFor(key).length === 0);
  return shared === undefined
    ? { specs: keys.flatMap(specsFor) }
    : { full: `the shared text "${shared}" changed` };
}

function classify(file, context) {
  const spec = SPEC_FILE.exec(file);
  if (spec !== null) {
    return { specs: [spec[1]] };
  }
  // The app's sources, its web export and the image: the `/play` page plays them, and its sign-in rides the player session.
  if (PLAY_BUILD.some((pattern) => pattern.test(file))) {
    return { specs: PLAY_SPECS };
  }
  if (SUPPORT_FILE.test(file)) {
    return classifySupport(file, context);
  }
  if (WIRING.has(file)) {
    return context.additive.has(file)
      ? { specs: [] }
      : { full: `${file} was edited, not only added to` };
  }
  if (SHARED.some((pattern) => pattern.test(file))) {
    return { full: `${file} is shared code` };
  }
  if (MESSAGE_FILES.includes(file)) {
    return classifyMessages(context.messageKeys);
  }
  if (LAYOUT_ONLY.some((pattern) => pattern.test(file))) {
    return { specs: [] };
  }
  const specs = specsFor(file);
  return specs.length > 0 ? { specs } : { full: `${file} belongs to no area` };
}

/**
 * The browser specs a change needs: `{ all: true, reason }` for the whole suite, or `{ all: false, specs }` with the
 * layout check and the specs of each changed area. `context.messageKeys` are the changed keys of MESSAGE_FILES (undefined
 * when they could not be read); `context.additive` is the set of changed files whose diff only adds lines.
 */
export function planBrowserSpecs(files, context) {
  const picked = new Set();
  for (const file of files.filter((name) => matches(E2E, name))) {
    const verdict = classify(file, context);
    if (verdict.full !== undefined) {
      return { all: true, reason: verdict.full };
    }
    verdict.specs.forEach((stem) => picked.add(stem));
  }
  [...LAYOUT_SPECS, ...NIGHTLY_SPECS].forEach((stem) => picked.delete(stem));
  if (picked.size > MAX_AREA_SPECS) {
    return { all: true, reason: `${picked.size} specs across the changed areas` };
  }
  return { all: false, specs: [...LAYOUT_SPECS, ...[...picked].toSorted()] };
}

function matches(patterns, file) {
  return !TEST_FILE.test(file) && patterns.some((pattern) => pattern.test(file));
}

/** The alert rules, their promtool tests and the monitoring stack that loads a copy of them. */
const ALERTS = [/^ops\/alerts\//, /^ops\/monitoring\//];

/**
 * Whether a change needs promtool's rule checks (scripts/check-alerts.mjs): a file under ops/alerts/ or ops/monitoring/
 * changed, or the changed files are unknown (never skip on doubt).
 */
export function needsAlertChecks(files) {
  return files === undefined || files.some((file) => ALERTS.some((pattern) => pattern.test(file)));
}

/** The files `pnpm monitoring:validate` reads (the monitoring app, all of ops/alerts, our own server's alerts), and the job that runs it. */
const MONITORING = [
  /^ops\/monitoring\//,
  /^ops\/alerts\//,
  /^ops\/server\/monitoring\//,
  /^\.github\/workflows\/ci\.yml$/,
];

/**
 * Whether a change needs the Docker check of the monitoring app (`pnpm monitoring:validate`, about 5 minutes):
 * a file it builds or reads changed, or the changed files are unknown (never skip on doubt).
 */
export function needsMonitoringValidation(files) {
  return (
    files === undefined || files.some((file) => MONITORING.some((pattern) => pattern.test(file)))
  );
}

function git(args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

/** The changed files and which of them only gained lines, or undefined when the base is missing or unknown. */
export function changesSince(base) {
  if (base === undefined || base === "" || /^0+$/.test(base)) {
    return undefined;
  }
  try {
    const rows = git([
      "-c",
      "core.quotepath=false",
      "diff",
      "--numstat",
      "--no-renames",
      `${base}...HEAD`,
    ])
      .split("\n")
      .filter((line) => line !== "")
      .map((line) => line.split("\t"));
    return {
      files: rows.map(([, , file]) => file),
      additive: new Set(rows.filter(([, deleted]) => deleted === "0").map(([, , file]) => file)),
    };
  } catch {
    return undefined;
  }
}

/** The text of every message file that `commit` has, one after another. */
function messagesAt(commit) {
  const files = git(["ls-tree", "--full-tree", "--name-only", commit, "--", ...MESSAGE_FILES]);
  return files
    .split("\n")
    .filter((file) => file !== "")
    .map((file) => git(["show", `${commit}:${file}`]))
    .join("\n");
}

function messageKeysSince(base) {
  try {
    const origin = git(["merge-base", base, "HEAD"]).trim();
    const before = messagesAt(origin);
    return before === "" ? undefined : changedMessageKeys(before, messagesAt("HEAD"));
  } catch {
    return undefined;
  }
}

/** The `web`, `e2e` and `specs` output lines, plus the reason for the choice. */
export function scopeOutput(changes, base, root) {
  const files = changes?.files;
  const touches = (patterns) =>
    files === undefined || files.some((file) => matches(patterns, file));
  const web = touches(WEB);
  const e2e = touches(E2E);
  const lines = (specs) => [`web=${web}`, `e2e=${e2e}`, `specs=${specs}`, ""].join("\n");
  if (!e2e) {
    return { lines: lines(""), reason: "no browser specs: nothing they cover changed" };
  }
  const plan =
    files === undefined ? UNKNOWN : planBrowserSpecs(files, contextOf(changes, base, root));
  if (plan.all) {
    return { lines: lines("all"), reason: `all browser specs: ${plan.reason}` };
  }
  const existing = plan.specs.filter((stem) =>
    existsSync(join(root, "apps", "web", "e2e", `${stem}.spec.ts`)),
  );
  return {
    lines: lines(existing.map((stem) => `e2e/${stem}.spec.ts`).join(" ")),
    reason: `browser specs: ${existing.join(", ")}`,
  };
}

const UNKNOWN = { all: true, reason: "the changed files are unknown" };

function e2eSources(root) {
  const dir = join(root, "apps", "web", "e2e");
  return new Map(
    readdirSync(dir)
      .filter((name) => name.endsWith(".ts"))
      .map((name) => [name.slice(0, -".ts".length), readFileSync(join(dir, name), "utf8")]),
  );
}

function contextOf(changes, base, root) {
  const messageKeys = changes.files.some((file) => MESSAGE_FILES.includes(file))
    ? messageKeysSince(base)
    : [];
  const sources = e2eSources(root);
  return {
    messageKeys,
    additive: changes.additive,
    importersOf: (helper) => (sources.has(helper) ? importersIn(sources, helper) : []),
  };
}

function main(base) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const changes = changesSince(base);
  const { lines, reason } = scopeOutput(changes, base, root);
  const monitoring = needsMonitoringValidation(changes?.files);
  process.stderr.write(`${reason}\nmonitoring check: ${monitoring}\n`);
  process.stdout.write(`${lines}monitoring=${monitoring}\n`);
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main(process.argv[2]);
}
