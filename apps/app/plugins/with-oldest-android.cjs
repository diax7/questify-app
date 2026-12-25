/**
 * The oldest Android the app is offered to: 9, as decided (NFR-008). Expo's own limit is 7. A store would then offer the app
 * to phones nobody tries it on, and Android 7.0 does not know the maker of our website's certificate. Expo's Gradle plugin
 * reads this property.
 */
const { withGradleProperties } = require("expo/config-plugins");

const OLDEST = { type: "property", key: "android.minSdkVersion", value: "28" };

module.exports = (config) =>
  withGradleProperties(config, (mod) => {
    mod.modResults = [...mod.modResults.filter((line) => line.key !== OLDEST.key), OLDEST];
    return mod;
  });
