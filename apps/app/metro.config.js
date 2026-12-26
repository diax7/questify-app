const { existsSync } = require("node:fs");
const { dirname, join, resolve } = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

/** A file the app takes in place of the one that was asked for, on every platform; `takes` starts at the file that asks, unless it is a whole path. */
const IN_PLACE = [
  // Zod brings its own error texts in 63 languages (a third of a megabyte). The app never shows them: every text of ours
  // comes from `@questify/shared`. So the list of languages is only its default, English.
  {
    name: "../locales/index.js",
    askedFrom: /[\\/]zod[\\/]v4[\\/]/,
    takes: join("..", "locales", "en.js"),
  },
  // The texts only the web shows (the dashboard, the console, the event's public pages, the screens at a venue) are half a
  // megabyte the app never reads: it takes the empty list in their place. Which texts those are is guarded by
  // `packages/shared/src/i18n/readers.test.ts` (AS-24).
  {
    name: "./pages",
    askedFrom: /[\\/]shared[\\/]src[\\/]i18n[\\/]messages\.ts$/,
    takes: "pages.none.ts",
  },
  // In a browser the router gives one of its own steps back a tenth of a second, and builds the whole app anew when the
  // browser is slower than that. Ours waits for the step (`src/platform/browser-steps.ts`).
  {
    name: "./createMemoryHistory",
    askedFrom: /[\\/]expo-router[\\/]build[\\/]fork[\\/]useLinking\.js$/,
    takes: join(__dirname, "src", "platform", "browser-steps.ts"),
  },
];

/**
 * Staff work is done on a phone (T-803): in the browser each page of operator mode leads back to Home, so what those pages
 * do is not in the script a player waits for. The router asks for a page by its whole path, from its own list of them.
 */
const STAFF_PAGE = /[\\/]app[\\/]operator(?:-invite|[\\/]\[eventId\])[\\/]/;
const ROUTER_LIST = /[\\/]app\?ctx=\w+$/;
const ON_PHONES = join(__dirname, "src", "operator", "OnPhones.tsx");

function inPlaceOf(moduleName, asker, platform) {
  if (platform === "web" && STAFF_PAGE.test(moduleName) && ROUTER_LIST.test(asker)) {
    return ON_PHONES;
  }
  const rule = IN_PLACE.find(({ name, askedFrom }) => name === moduleName && askedFrom.test(asker));
  return rule === undefined ? undefined : resolve(dirname(asker), rule.takes);
}

/**
 * The app imports its own files with their extension (`#src/push/push-native.ts`, rules.md), and Metro picks a
 * `.web.ts` sibling only for an import without one. So on the web, an `#src/...ts` or `#src/...tsx` import takes its
 * `name.web.ts` (or `.web.tsx`) when the file exists: that is how the web build gets its no-op haptics, push and NFC and
 * never bundles the native modules behind them (T-803). A phone build is untouched.
 */
function webSiblingOf(moduleName, platform) {
  const match = platform === "web" ? /^#src\/(.*)\.(tsx?)$/.exec(moduleName) : null;
  if (match === null || match[1].endsWith(".web")) {
    return undefined;
  }
  const filePath = join(__dirname, "src", `${match[1]}.web.${match[2]}`);
  return existsSync(filePath) ? filePath : undefined;
}

config.resolver.resolveRequest = (context, moduleName, platform) => {
  const filePath =
    inPlaceOf(moduleName, context.originModulePath, platform) ?? webSiblingOf(moduleName, platform);
  return filePath === undefined
    ? context.resolveRequest(context, moduleName, platform)
    : { type: "sourceFile", filePath };
};

module.exports = config;
