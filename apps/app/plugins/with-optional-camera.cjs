/**
 * The app wants a camera and can do without: everything but scanning and taking a photo works on a phone that has none.
 * Google Play cannot know that. From the camera permission alone it concludes that a back camera with autofocus is needed,
 * and hides the app from every other phone and tablet.
 */
const { withAndroidManifest } = require("expo/config-plugins");

const OPTIONAL = ["android.hardware.camera", "android.hardware.camera.autofocus"].map((name) => ({
  $: { "android:name": name, "android:required": "false" },
}));

module.exports = (config) =>
  withAndroidManifest(config, (mod) => {
    const { manifest } = mod.modResults;
    manifest["uses-feature"] = [...(manifest["uses-feature"] ?? []), ...OPTIONAL];
    return mod;
  });
