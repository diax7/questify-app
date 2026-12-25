/**
 * The native half of the app, written down (AS-25).
 *
 * An over-the-air update reaches every installed build with the same `version`. A build with other native parts therefore
 * needs another `version`, or an update could reach a build that lacks a part it needs. `native-record.json` holds the
 * version with its native parts, and the test beside this file fails as soon as they differ from the app. Then raise
 * `version` in `app.json` and run:
 *
 *   node apps/app/plugins/native-record.mjs
 *
 * As long as nobody has made a build of this version, no phone can have it and the number may stay: add `--not-built`.
 *
 * Expo's own fingerprint is not used: it also changes with every picture and server address, does not know that
 * `with-location.cjs` leaves a module out, and takes much longer. Expo 58 brings a calmer one: compare again then.
 */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = dirname(HERE);
const RECORD = join(HERE, "native-record.json");
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));

/** One question to Expo's linker, which decides what goes into a build. */
async function linker(...question) {
  const { stdout } = await promisify(execFile)(
    process.execPath,
    [
      "--no-warnings",
      "--eval",
      'require("expo/bin/autolinking")',
      "expo-modules-autolinking",
      ...question,
      "--json",
    ],
    { cwd: APP, maxBuffer: 16 * 1024 * 1024 },
  );
  return JSON.parse(stdout);
}

/** The packages whose code goes into the iPhone app, each with the folder of that code. */
export async function applePackages() {
  const [expo, native] = await Promise.all([
    linker("resolve", "--platform", "apple"),
    linker("react-native-config", "--platform", "ios"),
  ]);
  return [
    ["react-native", native.reactNativePath],
    ...expo.modules.flatMap(({ packageName, pods }) =>
      pods.map(({ podspecDir }) => [packageName, podspecDir]),
    ),
    ...Object.entries(native.dependencies).map(([name, { root }]) => [name, root]),
  ];
}

/** Every package with native code, and its version. */
async function nativePackages() {
  const [apple, android, ios, gradle] = await Promise.all([
    linker("resolve", "--platform", "apple"),
    linker("resolve", "--platform", "android"),
    linker("react-native-config", "--platform", "ios"),
    linker("react-native-config", "--platform", "android"),
  ]);
  const versions = new Map();
  for (const { packageName, packageVersion } of [...apple.modules, ...android.modules]) {
    versions.set(packageName, packageVersion);
  }
  const roots = [ios, gradle].flatMap((side) => [
    side.reactNativePath,
    ...Object.values(side.dependencies).map((dependency) => dependency.root),
  ]);
  for (const root of roots) {
    const { name, version } = readJson(join(root, "package.json"));
    versions.set(name, version);
  }
  return Object.fromEntries([...versions].toSorted(([a], [b]) => (a < b ? -1 : 1)));
}

/** Code without its comments and spaces: rewording a comment changes no build. */
const bare = (code) =>
  code
    .replaceAll(/\/\*[\s\S]*?\*\//g, "")
    .replaceAll(/^\s*\/\/.*$/gm, "")
    .replaceAll(/\s+/g, "");

/**
 * A short mark of the native settings: our plugins, and `app.json` without what no update can depend on (the version, the
 * website's settings, and what the app declares to Apple).
 */
function settingsMark(expo) {
  const { version: _version, web: _web, experiments: _experiments, ...native } = expo;
  const { privacyManifests: _declared, ...ios } = native.ios;
  const plugins = readdirSync(HERE)
    .filter((file) => file.endsWith(".cjs"))
    .toSorted()
    .map((file) => bare(readFileSync(join(HERE, file), "utf8")));
  return createHash("sha256")
    .update(JSON.stringify([{ ...native, ios }, plugins]))
    .digest("hex")
    .slice(0, 16);
}

/** The app as it is now, in the shape of the record. */
export async function nativeNow() {
  const { expo } = readJson(join(APP, "app.json"));
  return {
    version: expo.version,
    settings: settingsMark(expo),
    packages: await nativePackages(),
  };
}

const parts = ({ settings, packages }) => JSON.stringify([settings, packages]);
const isHigher = (version, than) => version.localeCompare(than, "en", { numeric: true }) > 0;

/** Other native parts under the same version may be written down only while no build of it exists; under a lower one, never. */
export const mayRecord = (record, now, notBuilt = false) =>
  parts(record) === parts(now) ||
  isHigher(now.version, record.version) ||
  (notBuilt && now.version === record.version);

export const readRecord = () => readJson(RECORD);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [record, now] = [readRecord(), await nativeNow()];
  if (!mayRecord(record, now, process.argv.includes("--not-built"))) {
    process.stderr.write(
      `The native half changed since ${record.version}. Raise "version" in apps/app/app.json first, or add ` +
        `--not-built if nobody has made a build of ${record.version} yet.\n`,
    );
    process.exit(1);
  }
  writeFileSync(RECORD, `${JSON.stringify(now, null, 2)}\n`);
  process.stdout.write(`Recorded ${now.version}.\n`);
}
