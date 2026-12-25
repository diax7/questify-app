import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as app from "./app";
import * as pages from "./pages";
import * as nothing from "./pages.none";

/**
 * The app is built without the texts of `pages.ts` (AS-24, `apps/app/metro.config.js`), and a text it does not have shows as
 * its key: "console.title" on a player's screen. Neither the types nor a test of a screen notice, because both read the
 * whole list. So this reads the sources of the app, and of the shared code it runs, for the texts they name.
 */

const REPO = join(import.meta.dirname, "../../../..");
/** The files of the lists themselves, and the code around them, name every text and show none. */
const LISTS = "packages/shared/src/i18n/";

const sources = ["apps/app/app", "apps/app/src", "packages/shared/src"].flatMap((folder) =>
  readdirSync(join(REPO, folder), { recursive: true, encoding: "utf8" })
    .map((file) => `${folder}/${file.replaceAll("\\", "/")}`)
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file) && !file.startsWith(LISTS))
    .map((file) => ({ file, text: readFileSync(join(REPO, file), "utf8") })),
);

const all = (text: string, pattern: RegExp): string[] =>
  [...text.matchAll(pattern)].map((match) => match[1] ?? "");

/**
 * The keys out of `keys` that a source names: whole (`"quests.done"`), as the start of a key it puts together
 * (`` `players.status.${status}` ``, `"players.status." + status`), or as the part in front of a dot that a helper adds
 * (`"players.status"`).
 */
function named(text: string, keys: readonly string[]): string[] {
  const whole = all(text, /["'`]([a-z]\w*(?:\.\w+)+)["'`]/g);
  const starts = [
    ...all(text, /`([a-z]\w*\.[\w.]*)\$\{/g),
    ...all(text, /["'`]([a-z]\w*\.[\w.]*)["'`]\s*\+/g),
    ...whole.map((part) => `${part}.`),
  ];
  const wanted = new Set(whole);
  return keys.filter((key) => wanted.has(key) || starts.some((start) => key.startsWith(start)));
}

describe("the texts the app is built with", () => {
  it("are all the app and the shared code name", () => {
    const keys = Object.keys(pages.PAGE_MESSAGES);
    const missing = sources.flatMap(({ file, text }) =>
      named(text, keys).map((key) => `move "${key}" from pages.ts to app.ts: ${file} names it`),
    );
    expect(missing).toEqual([]);
  });

  it("are named by the start of their key: nothing here can follow one that starts with a variable", () => {
    const blind = sources.filter(({ text }) => /\bt\(\s*`\$\{/.test(text));
    expect(blind.map(({ file }) => file)).toEqual([]);
  });

  it("stand in one list only, or the app and the web could show two wordings", () => {
    const both = Object.keys(app.APP_MESSAGES).filter((key) =>
      Object.hasOwn(pages.PAGE_MESSAGES, key),
    );
    expect(both).toEqual([]);
  });

  it("come with an empty list in the place of the web's", () => {
    expect(Object.keys(nothing)).toEqual(Object.keys(pages));
    expect(nothing.PAGE_MESSAGES).toEqual({});
  });
});

describe("the reading of a source", () => {
  const keys = ["hq.title", "hq.state.on", "hq.state.off", "hq.statement", "office.note"];

  it("knows every key by its shape: words with dots between them", () => {
    const odd = Object.keys({ ...app.APP_MESSAGES, ...pages.PAGE_MESSAGES }).filter(
      (key) => !/^[a-z]\w*(?:\.\w+)+$/.test(key),
    );
    expect(odd).toEqual([]);
  });

  it("finds a text named whole, in any quotes", () => {
    expect(named(`t("hq.title")`, keys)).toEqual(["hq.title"]);
    expect(named("const KEYS = { on: 'hq.state.on', note: `office.note` };", keys)).toEqual([
      "hq.state.on",
      "office.note",
    ]);
  });

  it("finds every text a computed key can reach", () => {
    const states = ["hq.state.on", "hq.state.off"];
    expect(named("t(`hq.state.${state}`)", keys)).toEqual(states);
    expect(named(`t("hq.state." + state)`, keys)).toEqual(states);
    expect(named(`stateText("hq.state", state)`, keys)).toEqual(states);
    expect(named("t(`hq.state${suffix}`)", keys)).toEqual([...states, "hq.statement"]);
  });

  it("leaves alone what only looks like one", () => {
    expect(named(`import { hq } from "./hq.title.ts"; hq.title; "hq.titles"`, keys)).toEqual([]);
  });
});
