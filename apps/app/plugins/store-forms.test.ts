import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_TERMS, FEATURES, MESSAGES, wordParams } from "@questify/shared";
import { describe, expect, it } from "vitest";

/**
 * The texts in `docs/store` that somebody copies into a store's form. A reviewer follows them word by word, so a button they
 * name must exist, a page they name must answer, and a text must fit its field. The two privacy forms must tell the same;
 * that the app itself says so too is held in `store-build.test.ts`.
 */
const APP = join(import.meta.dirname, "..");
const FORMS = join(APP, "../../docs/store");
const PAGES = join(APP, "../web/src/app/[lang]");
const read = (folder: string, file: string): string => readFileSync(join(folder, file), "utf8");
const files = readdirSync(FORMS).filter((file) => file.endsWith(".md"));
const forms = files.map((file) => ({ file, text: read(FORMS, file) }));

type Text = Readonly<{ where: string; limit: number; unit: string; text: string }>;

/** The texts to paste: each stands in a block whose first line names the limit of its field. */
const blocks: Text[] = forms.flatMap(({ file, text }) =>
  [...text.matchAll(/^```text max (\d+) (characters|bytes)\n([\s\S]*?)\n```$/gm)].map(
    ([, limit, unit = "", body = ""]) => ({
      where: `${file}: ${body.slice(0, 40)}`,
      limit: Number(limit),
      unit,
      text: body,
    }),
  ),
);

/** The short ones stand in tables: field, limit, English, Arabic. */
const cells: Text[] = forms.flatMap(({ file, text }) =>
  [
    ...text.matchAll(/^\| ([^|]+) \| (\d+) (characters|bytes) \| `([^`]+)` \| `([^`]+)` \|$/gm),
  ].flatMap(([, field, limit, unit = "", ...languages]) =>
    languages.map((body) => ({
      where: `${file}: ${field}`,
      limit: Number(limit),
      unit,
      text: body,
    })),
  ),
);

const ORIGIN: string = JSON.parse(read(APP, "eas.json")).build.production.env
  .EXPO_PUBLIC_QUEST_CODE_ORIGIN;
/** A text with its blanks filled in: our web address, and for the others more letters than any of them will have. */
const filled = (text: string): string =>
  text.replaceAll("{{WEB_ORIGIN}}", ORIGIN).replaceAll(/\{\{\w+\}\}/g, "x".repeat(40));

const quoted = (text: string): string[] =>
  [...text.matchAll(/"([^"\n]+)"/g)].map(([, words = ""]) => words);

/** What the notes for Apple call the feature behind each switch of the registry. */
const IN_THE_NOTES: Readonly<Record<string, string>> = {
  agenda: "agenda",
  bigScreen: "", // A page for the venue's screen, not a part of the app.
  boosts: "double points",
  cheers: "a cheers moment",
  community: "community goal",
  dailyChallenge: "daily challenge",
  dailyStreak: "day streak",
  dailyWord: "challenge and word",
  flashQuests: "flash quest",
  helpDesk: '"Get help"',
  invitationCampaigns: "event invitations",
  kiosks: "a kiosk",
  locationQuests: "Not in this version: quests by location",
  maps: 'Event > "Map"',
  meetSomeone: "meet someone",
  miniGames: "mini-games",
  nfcTags: "NFC tag",
  polls: "live poll",
  pushNotifications: "Notifications: after joining",
  questifyRanking: '"Questify ranking"',
  questRatings: "rating after a quest",
  ranking: '"Home": ranking',
  rankingToday: '"Home": ranking',
  shareQuests: "share (system share sheet",
  shop: 'Event > "Rewards"',
  stations: "show a changing code",
  usernameChanges: '"Edit profile"',
};

describe("the texts for the store forms", () => {
  it("names only buttons and titles the app has", () => {
    const words = wordParams(DEFAULT_TERMS, "en");
    const known = new Set(
      Object.values(MESSAGES).map(({ en }) =>
        en.replaceAll(/\{(\w+)\}/g, (blank, name: string) => words[name] ?? blank),
      ),
    );
    // The one name that is not a text of the app: the server gives it to the reviewer's event (migration 0144).
    known.add("App Review Demo");
    const paths = forms.flatMap(({ text }) => text.match(/"[^"\n]+"(?: > "[^"\n]+")+/g) ?? []);
    const named = new Set([...blocks.map(({ text }) => text), ...paths].flatMap(quoted));
    expect(named.size).toBeGreaterThan(20);
    expect([...named].filter((label) => !known.has(label))).toEqual([]);
  });

  it("names to Apple every feature a switch can bring back later (2.5.19)", () => {
    const notes = blocks.find(({ text }) => text.startsWith("WHAT THE APP IS"))?.text ?? "";
    const unnamed = Object.keys(FEATURES).filter(
      (feature) => !notes.includes(IN_THE_NOTES[feature] ?? `${feature}: not in this test`),
    );
    expect(unnamed).toEqual([]);
  });

  it("fits every text into its field", () => {
    const texts = [...blocks, ...cells];
    expect(texts.length).toBeGreaterThan(30);
    // A block without its limit would not be measured: every opening and closing line belongs to one that has it.
    const fences = forms.flatMap(({ text }) => text.match(/^```/gm) ?? []);
    expect(fences).toHaveLength(blocks.length * 2);
    const long = texts.filter(({ limit, unit, text }) => {
      const whole = filled(text);
      return (unit === "bytes" ? Buffer.byteLength(whole) : whole.length) > limit;
    });
    expect(long.map(({ where }) => where)).toEqual([]);
  });

  it("gives Apple only keywords it takes: longer than two letters, none twice", () => {
    const lists = cells.filter(({ where }) => where.endsWith("Apple: keywords"));
    expect(lists).toHaveLength(2);
    for (const { text } of lists) {
      const keywords = text.split(",");
      expect(keywords.filter((word) => word.trim() !== word || word.length < 3)).toEqual([]);
      expect(new Set(keywords).size).toBe(keywords.length);
    }
  });

  it("names only web pages that exist", () => {
    const named = forms.flatMap(({ text }) =>
      [...text.matchAll(/(?:\}\}|[`(])\/(?:ar|en)\/([\w-]+)/g)].map(([, page = ""]) => page),
    );
    expect(named).toContain("delete-account");
    expect([...new Set(named)].filter((page) => !existsSync(join(PAGES, page)))).toEqual([]);
  });

  it("was written for this version: read the forms again, then change the number in the README", () => {
    const [, version] = /for version \*\*([\d.]+)\*\*/.exec(read(FORMS, "README.md")) ?? [];
    expect(version).toBe(JSON.parse(read(APP, "app.json")).expo.version);
  });
});

/** Each data type of Apple's, as the app's own list spells it, in Google's words. */
const IN_GOOGLES_WORDS: Readonly<Record<string, readonly string[]>> = {
  Name: ["Name"],
  EmailAddress: ["Email address"],
  PhoneNumber: ["Phone number"],
  CoarseLocation: ["Approximate location"],
  PhotosorVideos: ["Photos"],
  GameplayContent: ["Other actions"],
  CustomerSupport: ["Other in-app messages", "Diagnostics"],
  OtherUserContent: ["Other user-generated content"],
  UserID: ["User IDs"],
  DeviceID: ["Device or other IDs"],
  ProductInteraction: ["App interactions"],
  CrashData: ["Crash logs"],
  OtherDataTypes: ["Other info"],
};
/** Only on Android: Google's code scanner sends its own speed and error codes. */
const ONLY_GOOGLE = { name: "Other app performance data", offers: false, suggestions: false };

describe("the two privacy forms", () => {
  const apple = read(FORMS, "app-store-privacy-labels.md");
  const google = read(FORMS, "play-data-safety.md");
  /** Apple's form, spelled as in the app's own list: "Photos or Videos" is `PhotosorVideos` there. */
  const ticked = [
    ...apple.matchAll(/^\| [^|>]+ > \*\*([^*|]+)\*\* \| ([^|]+) \| (?:\*\*)?(Yes|No)\b/gm),
  ].map(([, type = "", purposes = "", linked]) => ({
    type: type.replaceAll(" ", ""),
    purposes: purposes
      .split("; ")
      .map((purpose) =>
        purpose === "Developer's Advertising or Marketing"
          ? "DeveloperAdvertising"
          : purpose.replaceAll(" ", ""),
      ),
    linked: linked === "Yes",
  }));

  it("ticks in Apple's form what the app's own list says", () => {
    const list = [...apple.matchAll(/^\| `\.\.\.(\w+)`( \(not linked\))? \| (.+) \|$/gm)].map(
      ([, type, alone, purposes = ""]) => ({
        type,
        purposes: [...purposes.matchAll(/`(\w+)`/g)].map(([, purpose]) => purpose),
        linked: alone === undefined,
      }),
    );
    expect(ticked).toEqual(list);
  });

  it("tells Google about the same data, and which of it serves offers and suggestions", () => {
    const rows = [
      ...google.matchAll(
        /^\| \*\*([^*|]+)\*\* \| (?:Both|Collected) \| (?:Required|Optional) \| ([^|]+) \|/gm,
      ),
    ].map(([, name = "", why = ""]) => ({
      name,
      offers: why.includes("Advertising or marketing"),
      suggestions: why.includes("Personalization"),
    }));
    const same = ticked.flatMap(({ type, purposes }) =>
      (IN_GOOGLES_WORDS[type] ?? [`${type}: Google's word is missing in this test`]).map(
        (name) => ({
          name,
          offers: purposes.includes("DeveloperAdvertising"),
          suggestions: purposes.includes("ProductPersonalization"),
        }),
      ),
    );
    const sorted = (list: typeof rows) => list.toSorted((a, b) => a.name.localeCompare(b.name));
    expect(sorted(rows)).toEqual(sorted([...same, ONLY_GOOGLE]));
    // Section 3 ticks the types that section 4 then describes.
    const [, ticks = ""] =
      /^\| Group \| Types to tick \|\n\|[-|]+\|\n([\s\S]*?)\n\n/m.exec(google) ?? [];
    const names = [...ticks.matchAll(/^\| [^|]+ \| ([^|]+) \|$/gm)].flatMap(([, types = ""]) =>
      types === "none" ? [] : types.split("; "),
    );
    expect(names.toSorted()).toEqual(rows.map(({ name }) => name).toSorted());
  });
});
