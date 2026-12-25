/**
 * Shrinks the Android store build (AS-10). Google asks for it from 2027-02-15, and Expo 57 leaves it off. The second edit
 * matters: with the two switches alone R8 removes code but does not optimize it. Expo 58 turns the first switch and the
 * optimizing on by itself: with that move only the second switch (unused pictures) is still ours.
 */
const { withAppBuildGradle, withGradleProperties } = require("expo/config-plugins");

const SWITCHES = {
  "android.enableMinifyInReleaseBuilds": "true",
  "android.enableShrinkResourcesInReleaseBuilds": "true",
};
const RULES = '"proguard-android.txt"';

const withSwitches = (config) =>
  withGradleProperties(config, (mod) => {
    const others = mod.modResults.filter(
      (line) => !(line.type === "property" && line.key in SWITCHES),
    );
    const ours = Object.entries(SWITCHES).map(([key, value]) => ({ type: "property", key, value }));
    mod.modResults = [...others, ...ours];
    return mod;
  });

function optimized(gradle) {
  const reads = Object.keys(SWITCHES).every((name) => gradle.includes(`findProperty('${name}')`));
  if (!reads || !gradle.includes(RULES)) {
    throw new Error(
      "with-r8: app/build.gradle no longer reads these switches; Expo's template changed",
    );
  }
  return gradle.replace(RULES, '"proguard-android-optimize.txt"');
}

module.exports = (config) =>
  withAppBuildGradle(withSwitches(config), (mod) => {
    mod.modResults.contents = optimized(mod.modResults.contents);
    return mod;
  });
module.exports.optimized = optimized;
