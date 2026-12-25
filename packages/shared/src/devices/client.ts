import type { Language } from "#src/i18n/digits";

/** Browsers, most specific first: Edge and Opera also say Chrome, and Chrome also says Safari. */
const BROWSERS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bEdg(?:e|A|iOS)?\//, "Edge"],
  [/\b(?:OPR|Opera)\//, "Opera"],
  [/\bSamsungBrowser\//, "Samsung Internet"],
  [/\b(?:Firefox|FxiOS)\//, "Firefox"],
  [/\b(?:Chrome|CriOS|Chromium)\//, "Chrome"],
  [/\bSafari\//, "Safari"],
];

const TV = "TV";
/** Systems, most specific first: a TV or an iPad before the system it runs on. */
const SYSTEMS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b(?:Tizen|Web0S|webOS|SMART-TV|SmartTV|BRAVIA|AFT[A-Z])/i, TV],
  [/\biPad\b/, "iPadOS"],
  [/\b(?:iPhone|iPod)\b/, "iOS"],
  [/\bAndroid\b/, "Android"],
  [/\bCrOS\b/, "ChromeOS"],
  [/\bWindows\b/, "Windows"],
  [/\bMac OS X\b|\bMacintosh\b/, "macOS"],
  [/\bLinux\b/, "Linux"],
];

/** The words around the names, which stay as their makers write them in both languages. */
const WORDS: Readonly<Record<Language, Readonly<{ on: string; tv: string; unknown: string }>>> = {
  ar: { on: "على", tv: "تلفاز", unknown: "جهاز غير معروف" },
  en: { on: "on", tv: "a TV", unknown: "Unknown device" },
};

const first = (agent: string, table: ReadonlyArray<readonly [RegExp, string]>): string | null =>
  table.find(([pattern]) => pattern.test(agent))?.[1] ?? null;

/**
 * What a User-Agent says, reduced to a browser and a system name ("Chrome on Android", «Chrome على Android»), so a
 * person can tell a device apart (ADR-239, OD-20). Never a version, a model or anything else: at most 60 characters of
 * fixed words, empty when nothing is known.
 */
export function clientOf(agent: string | null | undefined, language: Language = "en"): string {
  const said = agent ?? "";
  const words = WORDS[language];
  const browser = first(said, BROWSERS);
  const found = first(said, SYSTEMS);
  const system = found === TV ? words.tv : found;
  return browser !== null && system !== null
    ? `${browser} ${words.on} ${system}`
    : (browser ?? system ?? "");
}

/** The same for a place that must say something: "Unknown device" when the User-Agent tells nothing. */
export const deviceName = (agent: string | null | undefined, language: Language): string =>
  clientOf(agent, language) || WORDS[language].unknown;
