/**
 * Location on or off, in one place (ADR-856): `"enabled"` beside this file in `app.json`.
 *
 * Off (version 1): the location module is not in the build, Android's two location permissions are blocked, and no text
 * and no privacy entry names the phone's location. On: the module, the permission, its texts in both languages and its row
 * in the iPhone's privacy manifest return together. One of the texts is about movement: the module's code can read it, so
 * Apple wants the text, though the app never asks. Either way it takes a new build with a new `version`. Whether players
 * see check-ins is the console's switch `locationQuests` (docs/store/README.md, "Bringing location back").
 */
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { withPodfile, withRunOnce, withSettingsGradle } = require("expo/config-plugins");
const { default: withExpoLocation } = require("expo-location/app.plugin");
const { version } = require("expo-location/package.json");

const MODULE = "expo-location";
const APP = join(__dirname, "..");
const PERMISSIONS = [
  "android.permission.ACCESS_COARSE_LOCATION",
  "android.permission.ACCESS_FINE_LOCATION",
];
const PRIVACY_ROW = {
  NSPrivacyCollectedDataType: "NSPrivacyCollectedDataTypePreciseLocation",
  NSPrivacyCollectedDataTypeLinked: true,
  NSPrivacyCollectedDataTypeTracking: false,
  NSPrivacyCollectedDataTypePurposes: ["NSPrivacyCollectedDataTypePurposeAppFunctionality"],
};

/** Changes one line of a generated file, or stops the build: a changed Expo template must not be skipped in silence. */
function replaceLine(text, line, next, file) {
  if (text.split(line).length !== 2) {
    throw new Error(
      `with-location: "${line.trim()}" is not in ${file} exactly once; Expo's template changed`,
    );
  }
  return text.replace(line, next);
}

const podfileWithout = (text) =>
  replaceLine(
    text,
    "use_expo_modules!\n",
    `use_expo_modules!(exclude: ['${MODULE}'])\n`,
    "Podfile",
  );
const settingsWithout = (text) =>
  replaceLine(
    text,
    "expoAutolinking.useExpoModules()\n",
    `expoAutolinking.exclude = ["${MODULE}"]\nexpoAutolinking.useExpoModules()\n`,
    "settings.gradle",
  );

const READER = "src/event/location.ts";
const COMMENTS = /\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm;
/**
 * On a phone, loading a package whose native half is missing closes the app: the module loader reports the error as
 * fatal, and a `try` around the import never sees it. So a build without the module is refused until the app's reader asks
 * for the module by name before it loads the package.
 */
function assertReaderAsksFirst(projectRoot) {
  const code = readFileSync(join(projectRoot, READER), "utf8").replace(COMMENTS, "");
  if (!/requireOptionalNativeModule\(\s*["']ExpoLocation["']\s*\)/.test(code)) {
    throw new Error(
      `with-location: location is off, but ${READER} loads ${MODULE} without asking ` +
        `requireOptionalNativeModule("ExpoLocation") first. This build would close when a player opens an event.`,
    );
  }
}

/** One of the two edits that leave the module out, made only when the app can live without it. */
const edit = (change) => (mod) => {
  assertReaderAsksFirst(mod.modRequest.projectRoot);
  mod.modResults.contents = change(mod.modResults.contents);
  return mod;
};

function withoutLocation(config) {
  const blocked = new Set([...(config.android?.blockedPermissions ?? []), ...PERMISSIONS]);
  const android = { ...config.android, blockedPermissions: [...blocked] };
  // Expo runs this package's own plugin whenever the package is installed. Marked as already run, it adds nothing.
  const marked = withRunOnce(
    { ...config, android },
    { plugin: (same) => same, name: MODULE, version },
  );
  return withSettingsGradle(withPodfile(marked, edit(podfileWithout)), edit(settingsWithout));
}

const readJson = (path) => JSON.parse(readFileSync(join(APP, path), "utf8"));
const withTexts = (path, texts) => {
  const words = readJson(path);
  return { ...words, ios: { ...words.ios, ...texts } };
};

function withLocation(config) {
  const texts = readJson("locales/location.json");
  const manifest = config.ios?.privacyManifests;
  const rows = manifest?.NSPrivacyCollectedDataTypes ?? [];
  return withExpoLocation(
    {
      ...config,
      ios: {
        ...config.ios,
        privacyManifests: { ...manifest, NSPrivacyCollectedDataTypes: [...rows, PRIVACY_ROW] },
      },
      locales: {
        ...config.locales,
        ar: withTexts(config.locales.ar, texts.ar),
        en: withTexts(config.locales.en, texts.en),
      },
    },
    {
      locationWhenInUsePermission: texts.en.NSLocationWhenInUseUsageDescription,
      motionUsagePermission: texts.en.NSMotionUsageDescription,
      locationAlwaysAndWhenInUsePermission: false,
      locationAlwaysPermission: false,
      isIosBackgroundLocationEnabled: false,
      isAndroidBackgroundLocationEnabled: false,
      isAndroidForegroundServiceEnabled: false,
    },
  );
}

/** Anything but `true` leaves location out. */
module.exports = (config, options) =>
  options?.enabled === true ? withLocation(config) : withoutLocation(config);
Object.assign(module.exports, { podfileWithout, settingsWithout, assertReaderAsksFirst });
