import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { applePackages } from "./native-record.mjs";

/**
 * What a store build really asks for and declares, held against the store forms in `docs/store`. Expo works the final
 * settings out of `app.json`, our plugins and the plugins of every installed package, so this reads its result: a package
 * that brings a permission of its own fails here, not in a store's review. What the Android libraries add later, while the
 * bundle is made, is not in it.
 */
const APP = join(import.meta.dirname, "..");
const read = (file: string): string => readFileSync(join(APP, file), "utf8");
const json = (file: string) => JSON.parse(read(file));

type Attributes = Readonly<{ $: Readonly<Record<string, string>> }>;
type Filter = Partial<Attributes> & Readonly<{ data?: readonly Attributes[] }>;
type Android = Readonly<{
  manifest: {
    manifest: {
      "uses-permission": Attributes[];
      "uses-feature": Attributes[];
      application: [Attributes & { activity: { "intent-filter": Filter[] }[] }];
    };
  };
  gradleProperties: { key: string; value: string }[];
}>;
type Ios = Readonly<{
  infoPlist: Record<string, unknown>;
  entitlements: Record<string, unknown>;
}>;

let android: Android;
let ios: Ios;
/** The data types the iPhone's privacy manifest declares, as a row of Apple's form: what for, and whose. */
type DataType = Readonly<{ type: string; purposes: string[]; linked: boolean; tracking: boolean }>;
let declared: DataType[];
/** The iPhone's texts in each language: a file, or what a plugin made of it. */
let locales: Record<string, string | { ios: Record<string, string> }>;
beforeAll(() => {
  const expo = createRequire(import.meta.url).resolve("expo/package.json");
  const out = execFileSync(
    process.execPath,
    [join(dirname(expo), "bin/cli"), "config", "--type", "introspect", "--json"],
    {
      cwd: APP,
      env: { ...process.env, CI: "1", EXPO_NO_TELEMETRY: "1" },
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
    },
  );
  const final = JSON.parse(out);
  ({ android, ios } = final["_internal"].modResults);
  ({ locales } = final);
  const key = "NSPrivacyCollectedDataType";
  const rows: Record<string, unknown>[] = final.ios.privacyManifests[`${key}s`];
  declared = rows.map((row) => ({
    type: String(row[key]).replace(key, ""),
    purposes: (row[`${key}Purposes`] as string[]).map((name) => name.replace(`${key}Purpose`, "")),
    linked: row[`${key}Linked`] === true,
    tracking: row[`${key}Tracking`] === true,
  }));
  // Expo works it out in a process of its own: seconds on a calm machine, longer beside the whole suite.
}, 120_000);

/** The Android permissions the app itself asks for, or those it takes out of what its packages ask for. */
const permissions = (which: "asked" | "taken out"): string[] =>
  android.manifest.manifest["uses-permission"]
    .filter(({ $ }) => ($["tools:node"] === "remove") === (which === "taken out"))
    .map(({ $ }) => String($["android:name"]).replace("android.permission.", ""))
    .toSorted();
/** The permissions in the table of `docs/store/README.md` with this word beside them. */
const listed = (origin: string): string[] =>
  [...read("../../docs/store/README.md").matchAll(/^\| `([\w.]+)` \| ([^|]+) \|/gm)]
    .flatMap(([, name = "", from]) => (from === origin ? [name] : []))
    .toSorted();
const application = () => android.manifest.manifest.application[0];
const links = (): Filter[] =>
  application()
    .activity.flatMap((activity) => activity["intent-filter"])
    .filter((filter) => filter.data !== undefined);
/** The iPhone's texts, by key. The local network one belongs to the developer's build: a store build removes it. */
const explained = (): string[] =>
  Object.keys(ios.infoPlist).filter(
    (key) => key.endsWith("UsageDescription") && key !== "NSLocalNetworkUsageDescription",
  );

const texts = (language: string): Record<string, string> => {
  const entry = locales[language];
  return typeof entry === "string" ? json(entry).ios : (entry?.ios ?? {});
};

const locationOn = (): boolean => {
  const plugins: unknown[] = json("app.json").expo.plugins;
  const [, options] = plugins.find(
    (entry) => Array.isArray(entry) && entry[0] === "./plugins/with-location.cjs",
  ) as [string, { enabled: boolean }];
  return options.enabled;
};

/**
 * What Apple guards on an iPhone: the key of the text, and the names by which code reaches it. Apple looks for these names in
 * every upload and refuses one without the text, also when they stand in a package's code that the app never calls
 * (ITMS-90683). The names come from Apple's page of each key.
 */
const GUARDED: Readonly<Record<string, RegExp>> = {
  NFCReaderUsageDescription: /\bNFC(?:NDEF|Tag)ReaderSession\b/,
  NSAppleMusicUsageDescription: /\bMPMedia(?:Library|Query|PickerController)\b/,
  NSBluetoothAlwaysUsageDescription: /\bCB(?:Central|Peripheral)Manager\b/,
  // The first is read by iPhones before iOS 17.
  NSCalendarsUsageDescription: /\bEKEventStore\b/,
  NSCalendarsFullAccessUsageDescription: /\bEKEventStore\b/,
  NSCameraUsageDescription: /\bAVCaptureDevice\b/,
  NSContactsUsageDescription: /\bCNContactStore\b/,
  NSFaceIDUsageDescription: /\bLAContext\b/,
  NSHealthShareUsageDescription: /\bHKHealthStore\b/,
  NSHomeKitUsageDescription: /\bHMHomeManager\b/,
  NSLocationWhenInUseUsageDescription: /\bCLLocationManager\b/,
  // Also through the camera, as `expo-camera` does for films.
  NSMicrophoneUsageDescription:
    /\b(?:AVAudioRecorder|AVAudioApplication|requestRecordPermission|AVMediaTypeAudio)\b|\bAVMediaType\b.*\.audio\b|\((?:for: )?\.audio\b/,
  NSMotionUsageDescription: /\bCM(?:SensorRecorder|Pedometer|MotionActivityManager)\b/,
  NSPhotoLibraryUsageDescription: /\bPH(?:PhotoLibrary|Asset|ImageManager)\b/,
  NSSpeechRecognitionUsageDescription: /\bSFSpeechRecognizer\b/,
  NSUserTrackingUsageDescription: /\bATTrackingManager\b/,
};

/**
 * The guarded things the packages of the iPhone app can reach: the key of each text, and one package that needs it. The
 * search cannot see the libraries those packages fetch at build time. On 2026-12-24 these were ZXingObjC, SDWebImage with its
 * WebP part and Reachability.swift; read by hand, only the first reaches something in the list, the camera.
 */
async function guardedInPackages(): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  for (const [name, folder] of await applePackages()) {
    if (name === "expo-location" && !locationOn()) continue;
    const files = readdirSync(folder, { recursive: true, encoding: "utf8" }).filter(
      (file) => /\.(?:swift|mm?|h)$/.test(file) && !/(?:^|\/)(?:node_modules|tests?)\//i.test(file),
    );
    for (const file of files) {
      const code = readFileSync(join(folder, file), "utf8");
      for (const [key, names] of Object.entries(GUARDED)) {
        if (!found.has(key) && names.test(code)) found.set(key, name);
      }
    }
  }
  return found;
}

const ORIGIN = new URL(
  json("eas.json").build.production.env.EXPO_PUBLIC_QUEST_CODE_ORIGIN as string,
);

describe("permissions", () => {
  it("asks Android for what the forms say, and takes out what they say (G4)", () => {
    expect(permissions("asked")).toEqual(listed("App"));
    expect(permissions("taken out")).toEqual(listed("Taken out"));
  });

  it("gives Apple a text for every guarded thing a package can reach, used or not", async () => {
    const guarded = await guardedInPackages();
    const without = [...guarded].filter(([key]) => !(key in ios.infoPlist));
    expect(without).toEqual([]);
    // The search does find what is there: the scanner opens the camera.
    expect([...guarded.keys()]).toContain("NSCameraUsageDescription");
  }, 300_000);

  it("has each text of an iPhone in both languages, and no other", () => {
    for (const language of ["ar", "en"]) {
      expect(Object.keys(texts(language)).toSorted(), language).toEqual(explained().toSorted());
    }
    for (const key of explained()) expect(ios.infoPlist[key], key).toBe(texts("en")[key]);
  });

  it("does nothing in the background", () => {
    expect(ios.infoPlist).not.toHaveProperty("UIBackgroundModes");
  });

  it("has location in every place or in none (ADR-856)", () => {
    const enabled = locationOn();
    expect({
      permission: permissions("asked").includes("ACCESS_FINE_LOCATION"),
      question: "NSLocationWhenInUseUsageDescription" in ios.infoPlist,
      declared: declared.some(({ type }) => type === "PreciseLocation"),
    }).toEqual({ permission: enabled, question: enabled, declared: enabled });
  });

  it("loads the location package in one file only, and only when it is needed", () => {
    const users = ["src", "app"].flatMap((folder) =>
      readdirSync(join(APP, folder), { recursive: true, encoding: "utf8" })
        .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
        .map((file) => join(folder, file))
        .filter((file) => /["']expo-location["']/.test(read(file))),
    );
    expect(users).toEqual(["src/event/location.ts"]);
    expect(read("src/event/location.ts")).toMatch(/await import\("expo-location"\)/);
    expect(read("src/event/location.ts")).not.toMatch(/from "expo-location"/);
  });
});

describe("links that open the app (AS-11)", () => {
  it("lets the invitation and the team's link through, on the one web address", () => {
    const verified = links().filter((filter) => filter.$?.["android:autoVerify"] === "true");
    expect(verified).toHaveLength(1);
    const addresses = (verified[0]?.data ?? []).map(({ $ }) => {
      const { "android:pathPrefix": prefix, "android:path": path, ...rest } = $;
      return [rest["android:scheme"], rest["android:host"], prefix ? `${prefix}*` : path].join(" ");
    });
    expect(addresses).toEqual(
      ["/ar/e/*", "/en/e/*", "/ar/op", "/en/op"].map((path) => `https ${ORIGIN.host} ${path}`),
    );
    expect(ios.entitlements["com.apple.developer.associated-domains"]).toEqual([
      `applinks:${ORIGIN.host}`,
    ]);
  });

  it("answers to the app's own address besides, and to no developer's link (AS-23)", () => {
    const own = links().filter((filter) => filter.$?.["android:autoVerify"] !== "true");
    expect(own.flatMap(({ data }) => data?.map(({ $ }) => $["android:scheme"]))).toEqual([
      "questify",
    ]);
    const types = ios.infoPlist["CFBundleURLTypes"] as { CFBundleURLSchemes: string[] }[];
    expect(types.flatMap((type) => type.CFBundleURLSchemes)).toEqual([
      "questify",
      "app.questify.mobile",
    ]);
  });
});

describe("what the stores check", () => {
  it("declares to Apple the data types of the App Privacy form, for the same purposes (AS-09)", () => {
    const rows = read("../../docs/store/app-store-privacy-labels.md").matchAll(
      /^\| `\.\.\.(\w+)`( \(not linked\))? \| (.+) \|$/gm,
    );
    const form = [...rows].map(([, type, alone, purposes = ""]) => ({
      type,
      purposes: [...purposes.matchAll(/`(\w+)`/g)].map(([, purpose]) => purpose),
      linked: alone === undefined,
      tracking: false,
    }));
    expect(declared).toEqual(form);
  });

  it("reads NFC tags with the one format Apple allows (AS-01)", () => {
    expect(ios.entitlements["com.apple.developer.nfc.readersession.formats"]).toEqual(["TAG"]);
  });

  it("keeps the app's storage off backups and off the next phone (AS-17)", () => {
    expect(application().$).toMatchObject({
      "android:allowBackup": "false",
      "android:dataExtractionRules": "@xml/no_copies",
    });
  });

  it("shrinks the code and the pictures (AS-10)", () => {
    for (const name of ["Minify", "ShrinkResources"]) {
      expect(android.gradleProperties).toContainEqual(
        expect.objectContaining({ key: `android.enable${name}InReleaseBuilds`, value: "true" }),
      );
    }
  });

  it("offers both languages, tracks nobody and uses only the phone's own encryption", () => {
    expect(ios.infoPlist).toMatchObject({
      CFBundleLocalizations: ["ar", "en"],
      ITSAppUsesNonExemptEncryption: false,
    });
    expect(application().$["android:localeConfig"]).toBe("@xml/locales_config");
    expect(json("app.json").expo.ios.privacyManifests.NSPrivacyTracking).toBe(false);
  });

  it("is offered to phones and tablets without a back camera too", () => {
    const features = android.manifest.manifest["uses-feature"].map(({ $ }) => [
      $["android:name"],
      $["android:required"],
    ]);
    expect(features).toEqual([
      ["android.hardware.camera", "false"],
      ["android.hardware.camera.autofocus", "false"],
    ]);
  });

  it("is offered from Android 9 on, as decided (NFR-008)", () => {
    expect(android.gradleProperties).toContainEqual(
      expect.objectContaining({ key: "android.minSdkVersion", value: "28" }),
    );
  });

  it("has every picture it names (AS-22)", () => {
    const pictures = [...read("app.json").matchAll(/"\.\/(assets\/[^"]+)"/g)].map(
      (match) => match[1] ?? "",
    );
    expect(pictures).toEqual(
      expect.arrayContaining([
        "assets/brand/icon-dark.png",
        "assets/brand/icon-tinted.png",
        "assets/brand/adaptive-monochrome.png",
        "assets/brand/notification-icon.png",
      ]),
    );
    expect(pictures.filter((file) => !existsSync(join(APP, file)))).toEqual([]);
  });

  it("talks to the server under our own address, never to a test server (QD-21)", () => {
    const { env } = json("eas.json").build.production;
    expect(env.EXPO_PUBLIC_API_URL).toBe(`https://api.${ORIGIN.host}`);
  });
});
