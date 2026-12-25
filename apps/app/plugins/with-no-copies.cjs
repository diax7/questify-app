/**
 * Nothing the app keeps on an Android phone is copied to the cloud or to the person's next phone (AS-17). The app's storage
 * holds the install number the server tells phones apart by, so a copy would make two phones look like one.
 *
 * `android.allowBackup: false` in `app.json` is enough up to Android 11. From Android 12 some makers still copy from
 * phone to phone, and only this rules file stops them. A place that is not listed is copied, so all of them are.
 */
const { mkdirSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require("expo/config-plugins");

const NAME = "no_copies";
const PLACES = [
  "root",
  "file",
  "database",
  "sharedpref",
  "external",
  "device_root",
  "device_file",
  "device_database",
  "device_sharedpref",
];

function rules() {
  const nothing = PLACES.map((place) => `    <exclude domain="${place}" path="." />`).join("\n");
  const ways = ["cloud-backup", "device-transfer"].map(
    (way) => `  <${way}>\n${nothing}\n  </${way}>`,
  );
  return `<?xml version="1.0" encoding="utf-8"?>\n<data-extraction-rules>\n${ways.join("\n")}\n</data-extraction-rules>\n`;
}

const withRulesFile = (config) =>
  withDangerousMod(config, [
    "android",
    (mod) => {
      const folder = join(mod.modRequest.platformProjectRoot, "app/src/main/res/xml");
      mkdirSync(folder, { recursive: true });
      writeFileSync(join(folder, `${NAME}.xml`), rules());
      return mod;
    },
  ]);

module.exports = (config) =>
  withAndroidManifest(withRulesFile(config), (mod) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    app.$["android:dataExtractionRules"] = `@xml/${NAME}`;
    return mod;
  });
module.exports.rules = rules;
