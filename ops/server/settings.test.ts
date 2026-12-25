// The kit's list of settings (settings.json) against the programs that read them: everything the API and the website ask for
// is on it, what the kit hands them starts them, and a wrong value is refused by the kit exactly when they refuse it.
import { execFileSync, spawnSync } from "node:child_process";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { globSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const KIT = import.meta.dirname;
const ROOT = join(KIT, "..", "..");

type Values = Readonly<Record<string, string>>;
type Entry = Readonly<{
  name: string;
  from: string;
  need: string;
  example?: string;
  default?: string;
  to?: readonly string[];
}>;
/** What a person filled in: the settings file, the key files, and what a rotation changed among the secrets. */
type Filled = Readonly<{ typed: Values; keys: Values; secrets?: Values }>;
/** What the kit makes of it. The containers' settings are there only when nothing is wrong. */
type Seen = Readonly<{
  problems: readonly string[];
  on: readonly string[];
  off: readonly string[];
  api: Values;
  web: Values;
}>;

const catalogue = JSON.parse(readFileSync(join(KIT, "settings.json"), "utf8")) as {
  features: { key: string }[];
  settings: Entry[];
  elsewhere: Values;
  never: Values;
};

const keyOf = (kind: "rsa" | "ec") =>
  (kind === "rsa"
    ? generateKeyPairSync("rsa", { modulusLength: 2048 })
    : generateKeyPairSync("ec", { namedCurve: "P-256" })
  ).privateKey
    .export({ type: "pkcs8", format: "pem" })
    .toString();
const RSA = keyOf("rsa");

const google = (facts: Values = {}) =>
  JSON.stringify({
    type: "service_account",
    project_id: "questify-proof",
    client_email: "proof@questify-proof.iam.gserviceaccount.com",
    private_key: RSA,
    token_uri: "https://oauth2.googleapis.com/token",
    ...facts,
  });

/** A good value for every setting a person types (its own example, where it has one), and for every key file. */
const TYPED: Values = {
  ...Object.fromEntries(
    catalogue.settings
      .filter((one) => one.from === "person" && one.default === undefined)
      .map((one) => [one.name, one.example ?? `made-up-${one.name.toLowerCase()}`]),
  ),
  MSEGAT_SENDER: "Questify",
  MSEGAT_PROMO_SENDER: "Questify-AD",
};
const KEYS: Values = {
  "gmail.json": google(),
  "fcm.json": google(),
  "play-integrity.json": google(),
  "apns.p8": keyOf("ec"),
};
const GOOD: Filled = { typed: TYPED, keys: KEYS };
/** Only what nobody can do without. */
const LEAST: Filled = {
  typed: Object.fromEntries(
    catalogue.settings
      .filter((one) => ["always", "second-place"].includes(one.need) && TYPED[one.name])
      .map((one) => [one.name, TYPED[one.name] as string]),
  ),
  keys: { "gmail.json": google() },
};

const SECRETS: Values = {
  ...Object.fromEntries(
    catalogue.settings
      .filter((one) => one.from === "made here")
      .map((one) => [one.name, randomBytes(30).toString("base64url")]),
  ),
  METRICS_PASSWORD_HASH: `$2a$10$${"a".repeat(53)}`,
};

/** The kit's own reading of many made-up /etc/questify folders, one after the other. */
const PROGRAM = `
import json, os, shutil, sys
sys.path.insert(0, sys.argv[1])
from kit import catalogue
def lines(values):
    return "".join(f"{name}={value}\\n" for name, value in values.items())
def put(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as file:
        file.write(text)
seen = []
asked = json.load(sys.stdin)
for one in asked["filled"]:
    shutil.rmtree(catalogue.ETC, ignore_errors=True)
    put(catalogue.SETTINGS, lines(one["typed"]))
    put(catalogue.SECRETS, lines({**asked["secrets"], **one.get("secrets", {})}))
    for name, text in one["keys"].items():
        put(f"{catalogue.KEYS}/{name}", text)
    s = catalogue.load()
    found = {"problems": [name for name, _ in s.problems], "on": sorted(s.on), "off": [f["key"] for f, _ in s.off()]}
    if not s.problems:
        found.update({part: catalogue.environment(s, part) for part in ("api", "web")})
    seen.append(found)
print(json.dumps(seen))
`;

const folder = mkdtempSync(join(tmpdir(), "questify-settings-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

function readByKit(filled: readonly Filled[]): Seen[] {
  const said = execFileSync("python3", ["-I", "-c", PROGRAM, KIT], {
    env: { ...process.env, QUESTIFY_ROOT: folder },
    input: JSON.stringify({ secrets: SECRETS, filled }),
    encoding: "utf8",
  });
  return JSON.parse(said) as Seen[];
}

/** The apps' own readers, taken in as they are. */
const apps = {} as {
  loadConfig: (env: Values) => Record<string, any>;
  loadTelemetryConfig: (env: Values, server: Values) => Record<string, any>;
  readWebConfig: (env: Values) => Record<string, any>;
  appleFile: (text: string) => unknown;
  androidFile: (text: string) => unknown;
};
const telemetryOf = (env: Values) =>
  apps.loadTelemetryConfig(env, { nodeEnv: "production", release: "proof" });

let good: Seen;
let least: Seen;
beforeAll(async () => {
  [good, least] = readByKit([GOOD, LEAST]) as [Seen, Seen];
  Object.assign(
    apps,
    await import(join(ROOT, "apps/api/src/config.ts")),
    await import(join(ROOT, "apps/api/src/telemetry/config.ts")),
    await import(join(ROOT, "apps/web/src/lib/config.ts")),
    await import(join(ROOT, "apps/web/src/app/.well-known/app-links.ts")),
  );
});

/** The names a container gets from the kit. */
const handedTo = (container: string) =>
  catalogue.settings.flatMap((one) =>
    (one.to ?? [])
      .map((target) => target.split(":"))
      .filter(([where]) => where === container)
      .map(([, name]) => name ?? one.name),
  );
const known = (container: string) =>
  new Set([
    ...handedTo(container),
    ...Object.keys(catalogue.elsewhere),
    ...Object.keys(catalogue.never),
  ]);

/** Every name a reader looks at, whatever its value. */
function namesReadBy(read: (env: Values) => unknown, env: Values): string[] {
  const seen = new Set<string>();
  const get = (target: Values, name: string | symbol) => {
    if (typeof name === "string") seen.add(name);
    return target[name as string];
  };
  read(new Proxy(env, { get }));
  return [...seen];
}

/** The names an app takes straight from the machine, past its settings file. */
const namesInCode = (app: string) =>
  readdirSync(join(ROOT, "apps", app, "src"), { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file) && !file.includes(".test."))
    .flatMap((file) => [
      ...readFileSync(join(ROOT, "apps", app, "src", file), "utf8").matchAll(
        /process\.env(?:\.|\[")([A-Z][A-Z0-9_]+)/g,
      ),
    ])
    .map((match) => match[1] as string);

describe("the list of settings", () => {
  it("knows every name the API and the website read, and hands them nothing they do not read", () => {
    expect(good.problems).toEqual([]);
    const api = [
      ...namesReadBy(apps.loadConfig, good.api),
      ...namesReadBy(telemetryOf, good.api),
      ...namesInCode("api"),
    ];
    const web = [
      ...namesReadBy(apps.readWebConfig, good.web),
      ...namesInCode("web"),
      // Read by the server program Next.js makes, not by our code.
      "PORT",
      "KEEP_ALIVE_TIMEOUT",
    ];
    expect(api.filter((name) => !known("api").has(name))).toEqual([]);
    expect(web.filter((name) => !known("web").has(name))).toEqual([]);
    expect(handedTo("api").filter((name) => !api.includes(name))).toEqual([]);
    expect(handedTo("web").filter((name) => !web.includes(name))).toEqual([]);
  });

  it("hands the dashboard only names its own files know", () => {
    const stack = globSync("ops/monitoring/stack/*", { cwd: ROOT, withFileTypes: true })
      .filter((one) => one.isFile())
      .map((one) => readFileSync(join(one.parentPath, one.name), "utf8"))
      .join("\n");
    const strangers = handedTo("monitoring").filter(
      (name) => !name.startsWith("GF_") && !stack.includes(name),
    );
    expect(strangers).toEqual([]);
  });

  it("knows every name the two CranL files give an app, so the two hosts cannot drift apart", () => {
    for (const file of ["staging", "production"]) {
      const { apps: declared } = JSON.parse(
        readFileSync(join(ROOT, "ops", "cranl", `${file}.json`), "utf8"),
      ) as { apps: Record<string, { env: Values }> };
      for (const [app, { env }] of Object.entries(declared)) {
        const strangers = Object.keys(env).filter((name) => !known(app).has(name));
        expect(strangers, `${file} ${app}`).toEqual([]);
      }
    }
  });

  it("has a setting for every feature, and a feature for every setting that is not always needed", () => {
    const needed = new Set(catalogue.settings.map((one) => one.need));
    const features = catalogue.features.map((one) => one.key);
    expect(features.filter((key) => !needed.has(key))).toEqual([]);
    const strangers = [...needed].filter(
      (key) => !["always", "optional", ...features].includes(key),
    );
    expect(strangers).toEqual([]);
  });
});

describe("what the kit hands over", () => {
  it("starts the API and the website with everything on", () => {
    expect(good.off).toEqual([]);
    const api = apps.loadConfig(good.api);
    expect(api).toMatchObject({
      nodeEnv: "production",
      trustProxyHops: 1,
      msegatPromoSender: "Questify-AD",
      auth: { securityAlertEmail: TYPED["SECURITY_ALERT_EMAIL"] },
      stores: { ios: TYPED["APP_STORE_URL"], android: TYPED["PLAY_STORE_URL"] },
      integrity: { appAttest: { development: false } },
    });
    const { push, integrity, storage, auth } = api;
    for (const on of [push.apns, push.fcm, integrity.play, storage, auth.resend])
      expect(on).toBeDefined();
    expect(telemetryOf(good.api)).toMatchObject({ exporter: "otlp", traceRatio: 0 });
    expect(apps.readWebConfig(good.web)).toMatchObject({
      apiOrigin: "http://api-a:3000",
      webOrigin: `https://${TYPED["WEB_HOST"]}`,
      consoleOrigin: `https://${TYPED["CONSOLE_HOST"]}`,
      playerWebSession: false,
    });
    expect(apps.appleFile(good.web["APPLE_TEAM_ID"] as string)).toBeDefined();
    expect(apps.androidFile(good.web["ANDROID_CERT_SHA256"] as string)).toBeDefined();
  });

  it("starts them with only what is needed, and every feature but the copies' second place off", () => {
    expect(least.problems).toEqual([]);
    expect(least.on).toEqual(["second-place"]);
    const api = apps.loadConfig(least.api);
    expect(api["push"]).toEqual({ apns: undefined, fcm: undefined });
    expect(api["integrity"]).toEqual({ play: undefined, appAttest: undefined });
    expect(telemetryOf(least.api)).toMatchObject({ exporter: "off" });
    expect(() => apps.readWebConfig(least.web)).not.toThrow();
  });
});

/** [setting or key file, a wrong value, the program that reads it, the name it reads it by]. */
const WRONG: readonly (readonly [string, string, "api" | "web", string?])[] = [
  ["MAIL_FROM", "nobody", "api"],
  ["GMAIL_ACT_AS", "two@example.sa three@example.sa", "api"],
  ["SECURITY_ALERT_EMAIL", "nobody", "api"],
  ["SECURITY_ALERT_EMAIL", "", "api"],
  ["MIN_APP_VERSION", "one", "api"],
  ["DATABASE_POOL_SIZE", "0", "api"],
  ["DATABASE_POOL_SIZE", "ten", "api"],
  ["APNS_KEY_ID", "short", "api"],
  ["APNS_TEAM_ID", "lowercase1", "api"],
  ["APNS_TOPIC", "nodots", "api"],
  ["apns.p8", RSA, "api", "APNS_PRIVATE_KEY"],
  ["apns.p8", "no key at all", "api", "APNS_PRIVATE_KEY"],
  ["gmail.json", "{", "api", "GMAIL_SERVICE_ACCOUNT_KEY"],
  ["gmail.json", google({ token_uri: "https://a.example" }), "api", "GMAIL_SERVICE_ACCOUNT_KEY"],
  ["fcm.json", google({ project_id: "X" }), "api", "FCM_SERVICE_ACCOUNT"],
  ["fcm.json", google({ private_key: "none" }), "api", "FCM_SERVICE_ACCOUNT"],
  ["play-integrity.json", google({ client_email: "" }), "api", "PLAY_INTEGRITY_SERVICE_ACCOUNT"],
  ["PLAY_INTEGRITY_PACKAGE", "1.bad", "api"],
  ["APP_ATTEST_TEAM_ID", "short", "api"],
  ["APP_ATTEST_BUNDLE_ID", "nodots", "api"],
  ["MSEGAT_PROMO_SENDER", "questify", "api"],
  ["RESEND_API_KEY", "", "api"],
  ["MSEGAT_API_KEY", "", "api"],
  ["APP_STORE_URL", "https://example.sa/app", "web"],
  ["PLAY_STORE_URL", "http://play.google.com/store", "web"],
  ["PLAYER_WEB_SESSION", "yes", "web"],
];
const isKeyFile = (name: string) => name.includes(".");

describe("a wrong value", () => {
  let seen: Seen[];
  beforeAll(() => {
    seen = readByKit(
      WRONG.map(([name, value]) =>
        isKeyFile(name)
          ? { typed: TYPED, keys: { ...KEYS, [name]: value } }
          : { typed: { ...TYPED, [name]: value }, keys: KEYS },
      ),
    );
  });

  it.each(WRONG.map((one, at) => [one[0], at] as const))(
    "of %s is refused by the kit and by the program that reads it (%i)",
    (_name, at) => {
      const [setting, value, app, name] = WRONG[at] as (typeof WRONG)[number];
      expect(seen[at]?.problems).toEqual([isKeyFile(setting) ? `keys/${setting}` : setting]);
      const env = { ...good[app], [name ?? setting]: value };
      expect(() => (app === "api" ? apps.loadConfig : apps.readWebConfig)(env)).toThrow();
    },
  );

  it("of a secret is refused by the kit and by the API when it is another secret's value too, or keeps its number", () => {
    const rotation = {
      AUTH_KEY_ID: "2",
      AUTH_PREVIOUS_KEY_ID: "1",
      AUTH_PREVIOUS_SECRET: randomBytes(30).toString("base64url"),
    };
    const cases: readonly (readonly [Values, string?])[] = [
      [rotation],
      [{ ...rotation, AUTH_PREVIOUS_KEY_ID: "2" }, "AUTH_PREVIOUS_KEY_ID"],
      [
        { ...rotation, AUTH_PREVIOUS_SECRET: SECRETS["AUTH_SECRET"] as string },
        "AUTH_PREVIOUS_SECRET",
      ],
      [
        { ...rotation, AUTH_PREVIOUS_SECRET: SECRETS["QR_SECRET"] as string },
        "AUTH_PREVIOUS_SECRET",
      ],
      [{ MEDIA_URL_SECRET: SECRETS["AUTH_SECRET"] as string }, "MEDIA_URL_SECRET"],
    ];
    const read = readByKit(cases.map(([secrets]) => ({ ...GOOD, secrets })));
    expect(read.map((one) => one.problems)).toEqual(cases.map(([, name]) => (name ? [name] : [])));
    for (const [secrets, name] of cases) {
      const start = () => apps.loadConfig({ ...good.api, ...secrets });
      if (name) expect(start).toThrow(`${name} must differ from `);
      else expect(start).not.toThrow();
    }
  });

  it("is refused in what no program could tell: a page's setting, two equal names, half a feature, a typing mistake", () => {
    const { ALERT_SMTP_PASSWORD: _password, ...half } = TYPED;
    const wrong = [
      { ...TYPED, APPLE_TEAM_ID: "short" },
      { ...TYPED, ANDROID_CERT_SHA256: "AB:CD" },
      { ...TYPED, CONSOLE_HOST: TYPED["WEB_HOST"] as string },
      half,
      { ...TYPED, WEB_HOTS: "a.example.sa" },
      { ...TYPED, S3_BUCKET: "photos" },
      { ...TYPED, HTTPS_PORT: "80" },
    ].map((typed) => ({ typed, keys: KEYS }));
    expect(readByKit(wrong).map((one) => one.problems)).toEqual([
      ["APPLE_TEAM_ID"],
      ["ANDROID_CERT_SHA256"],
      [""],
      ["ALERT_SMTP_PASSWORD"],
      ["WEB_HOTS"],
      ["S3_BUCKET"],
      ["HTTPS_PORT"],
    ]);
    expect(() => apps.appleFile("short")).toThrow();
    expect(() => apps.androidFile("AB:CD")).toThrow();
  });
});

/** The same names, each with a value that must never be seen again. */
const hidden = (values: Values): Values =>
  Object.fromEntries(Object.keys(values).map((name) => [name, `sentinel nobody may see ${name}`]));

describe("questify check", () => {
  it("never shows a value, right or wrong", () => {
    readByKit([{ typed: hidden(TYPED), keys: hidden(KEYS) }]);
    const done = spawnSync(join(KIT, "questify"), ["check"], {
      env: { ...process.env, QUESTIFY_ROOT: folder },
      encoding: "utf8",
    });
    const log = readFileSync(join(folder, "var", "log", "questify", "questify.log"), "utf8");
    expect(done.status).toBe(1);
    expect(done.stdout).toContain("STOP  keys/gmail.json");
    expect(done.stdout).toContain("STOP  WEB_HOST must be a name");
    for (const text of [done.stdout, done.stderr, log]) {
      expect(text).not.toContain("sentinel");
      for (const secret of Object.values(SECRETS)) expect(text).not.toContain(secret);
    }
  });
});
