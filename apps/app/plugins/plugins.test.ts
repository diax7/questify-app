import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

// Unpacking the template and drawing pictures takes seconds on a calm machine, longer beside the whole suite.
vi.setConfig({ testTimeout: 120_000 });

/**
 * The plugins change generated files by their exact lines. These read the template of the installed Expo version, so an
 * upgrade that changes a line fails here and not in a cloud build.
 */
const load = createRequire(import.meta.url);
const location = load("./with-location.cjs");
const copies = load("./with-no-copies.cjs");
const r8 = load("./with-r8.cjs");
const splash = load("./with-splash-light.cjs");

const template = (file: string): string =>
  execFileSync(
    "tar",
    ["-xzOf", join(dirname(load.resolve("expo/package.json")), "template.tgz"), `package/${file}`],
    { encoding: "utf8" },
  );

describe("leaving location out", () => {
  const folders: string[] = [];
  afterEach(() => {
    for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
  });
  const projectWith = (reader: string): string => {
    const root = mkdtempSync(join(tmpdir(), "with-location-"));
    folders.push(root);
    mkdirSync(join(root, "src/event"), { recursive: true });
    writeFileSync(join(root, "src/event/location.ts"), reader);
    return root;
  };

  it("takes the module out of both generated projects", () => {
    expect(location.podfileWithout(template("ios/Podfile"))).toContain(
      "\n  use_expo_modules!(exclude: ['expo-location'])\n",
    );
    expect(location.settingsWithout(template("android/settings.gradle"))).toContain(
      '\nexpoAutolinking.exclude = ["expo-location"]\nexpoAutolinking.useExpoModules()\n',
    );
  });

  it("stops the build when a template line is gone, or there twice", () => {
    expect(() => location.podfileWithout("target 'Questify' do\nend\n")).toThrow(/Podfile/);
    const line = "expoAutolinking.useExpoModules()\n";
    expect(() => location.settingsWithout(line + line)).toThrow(/settings\.gradle/);
  });

  it("stops the build while the app would close without the module", () => {
    const loads = 'const Location = await import("expo-location");\n';
    expect(() => location.assertReaderAsksFirst(projectWith(loads))).toThrow(
      /would close when a player opens an event/,
    );
    const asks = 'if (requireOptionalNativeModule("ExpoLocation") === null) return null;\n';
    expect(() => location.assertReaderAsksFirst(projectWith(asks + loads))).not.toThrow();
    // Only code counts: a comment that names the question does not ask it.
    for (const comment of [`  // ${asks}`, `/** ${asks} */\n`]) {
      expect(() => location.assertReaderAsksFirst(projectWith(comment + loads))).toThrow(
        /would close/,
      );
    }
  });
});

/** The parts of `app.json` the location setting touches. */
const app = () => ({
  name: "Questify",
  slug: "questify",
  ios: { privacyManifests: { NSPrivacyTracking: false, NSPrivacyCollectedDataTypes: [] } },
  android: { blockedPermissions: ["android.permission.RECORD_AUDIO"] },
  locales: { ar: "./locales/ar.json", en: "./locales/en.json" },
});

describe("the location setting", () => {
  it("brings the permission's texts in both languages and the privacy row back together", () => {
    const on = location(app(), { enabled: true });
    expect(on.android.blockedPermissions).toEqual(["android.permission.RECORD_AUDIO"]);
    expect(on.android.permissions).toEqual([
      "android.permission.ACCESS_COARSE_LOCATION",
      "android.permission.ACCESS_FINE_LOCATION",
    ]);
    const rows = on.ios.privacyManifests.NSPrivacyCollectedDataTypes;
    expect(rows.map((row: Record<string, unknown>) => row["NSPrivacyCollectedDataType"])).toEqual([
      "NSPrivacyCollectedDataTypePreciseLocation",
    ]);
    expect(on.locales.ar.ios.NSLocationWhenInUseUsageDescription).toMatch(/موقعك/);
    expect(on.locales.en.ios.NSLocationWhenInUseUsageDescription).toMatch(/your location/);
    // The module's code can read movement, so Apple wants this text as well.
    expect(on.locales.ar.ios.NSMotionUsageDescription).toMatch(/حركتك/);
    expect(on.locales.en.ios.NSMotionUsageDescription).toMatch(/your movement/);
    // The other permission texts stay.
    expect(Object.keys(on.locales.ar.ios)).toContain("NSCameraUsageDescription");
  });

  it.each([{ enabled: false }, { enabled: "true" }, {}, undefined])(
    "leaves location out when it is %o",
    (options) => {
      const off = location(app(), options);
      expect(off.android.blockedPermissions).toEqual([
        "android.permission.RECORD_AUDIO",
        "android.permission.ACCESS_COARSE_LOCATION",
        "android.permission.ACCESS_FINE_LOCATION",
      ]);
      expect(off.ios.privacyManifests.NSPrivacyCollectedDataTypes).toEqual([]);
      expect(off.locales).toEqual(app().locales);
    },
  );
});

describe("no copies of the app's storage", () => {
  it("names every place an app can store in, for the cloud and for the next phone", () => {
    const rules: string = copies.rules();
    const places = ["root", "file", "database", "sharedpref", "external"];
    const all = [...places, ...places.slice(0, 4).map((place) => `device_${place}`)];
    for (const way of ["cloud-backup", "device-transfer"]) {
      const part = rules.slice(rules.indexOf(`<${way}>`), rules.indexOf(`</${way}>`));
      expect([...part.matchAll(/<exclude domain="(\w+)" path="\." \/>/g)].map((m) => m[1])).toEqual(
        all,
      );
    }
    expect(rules).not.toContain("<include");
  });
});

describe("the oldest Android (NFR-008)", () => {
  it("is still read by Expo from the property with-oldest-android.cjs writes", () => {
    const near = createRequire(load.resolve("expo/package.json"));
    const linker = dirname(near.resolve("expo-modules-autolinking/package.json"));
    const reader = join(
      linker,
      "android/expo-gradle-plugin/expo-autolinking-settings-plugin/src/main/kotlin/expo/modules/plugin",
      "ExpoAutolinkingSettingsExtension.kt",
    );
    expect(readFileSync(reader, "utf8")).toContain('"android.minSdkVersion" to "minSdk"');
  });
});

/** The largest difference between two colours, 0 to 255. */
const apart = (a: number[], b: number[]): number =>
  Math.max(...a.map((value, index) => Math.abs(value - (b[index] ?? 0))));

describe("the opening picture", () => {
  const APP = join(import.meta.dirname, "..");
  const PICTURE = "assets/brand/splash.png";
  const sharp = createRequire(join(APP, "../api/package.json"))("sharp");
  /** The colour a fifth of the way in, half way down: the lantern's light, partly see-through. */
  const light = async (picture: string | Buffer): Promise<number[]> => {
    const { data, info } = await sharp(picture).raw().toBuffer({ resolveWithObject: true });
    const at = Math.round(info.height / 2) * info.width + Math.round(info.width / 5);
    return [...data.subarray(at * 4, at * 4 + 4)];
  };
  it("keeps the colour of the lantern's light", async () => {
    const original = await light(join(APP, PICTURE));
    expect(original[3]).toBeGreaterThan(10);
    expect(apart(await light(await splash.fitted(APP, PICTURE, 360)), original)).toBeLessThan(6);
  });

  it("still needs our own fitting: when this fails, Expo is fixed and with-splash-light.cjs can go", async () => {
    const theirs = await light(await splash.fitted(APP, PICTURE, 360, "contain"));
    expect(apart(theirs, await light(join(APP, PICTURE)))).toBeGreaterThan(50);
  });
});

describe("shrinking", () => {
  it("uses the rules that also optimize, in a template that reads the two switches", () => {
    const gradle: string = r8.optimized(template("android/app/build.gradle"));
    expect(gradle).toContain('getDefaultProguardFile("proguard-android-optimize.txt")');
    expect(gradle).not.toContain('"proguard-android.txt"');
  });

  it("stops the build when the template no longer reads a switch", () => {
    expect(() => r8.optimized('getDefaultProguardFile("proguard-android.txt")')).toThrow(
      /template changed/,
    );
  });
});
