import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * What `metro.config.js` puts in place of a file that was asked for, asked the way the bundler asks it. The first rule keeps
 * the web's texts out of the app (AS-24); `packages/shared/src/i18n/readers.test.ts` guards which texts those are.
 */

type Found = Readonly<{ type: string; filePath?: string }>;
type Context = Readonly<{ originModulePath: string; resolveRequest: () => Found }>;
type Metro = Readonly<{
  resolver: Readonly<{ resolveRequest: (from: Context, name: string, platform: string) => Found }>;
}>;

const metro = createRequire(import.meta.url)("../../metro.config.js") as Metro;
const TEXTS = join(import.meta.dirname, "../../../../packages/shared/src/i18n");
const APP = join(import.meta.dirname, "..");
const asUsual: Found = { type: "as usual" };

const resolve = (from: string, name: string, platform: string): Found =>
  metro.resolver.resolveRequest(
    { originModulePath: from, resolveRequest: () => asUsual },
    name,
    platform,
  );

describe("the texts in the app's build", () => {
  it.each(["ios", "android", "web"])("are without the web's own (%s)", (platform) => {
    expect(resolve(join(TEXTS, "messages.ts"), "./pages", platform)).toEqual({
      type: "sourceFile",
      filePath: join(TEXTS, "pages.none.ts"),
    });
  });

  it("are the app's own list, and a file of another folder called pages is left alone", () => {
    expect(resolve(join(TEXTS, "messages.ts"), "./app", "ios")).toBe(asUsual);
    expect(resolve(join(import.meta.dirname, "words.ts"), "./pages", "ios")).toBe(asUsual);
  });
});

describe("the other files the app takes in place of one", () => {
  it.each(["ios", "android", "web"])("are English alone for the validation library (%s)", (on) => {
    const zod = createRequire(join(TEXTS, "../../package.json")).resolve("zod/package.json");
    const found = resolve(join(zod, "../v4/classic/external.js"), "../locales/index.js", on);
    expect(found.filePath).toMatch(/[\\/]zod[\\/]v4[\\/]locales[\\/]en\.js$/);
    expect(existsSync(found.filePath ?? "")).toBe(true);
    expect(resolve(join(APP, "event/a.tsx"), "../locales/index.js", on)).toBe(asUsual);
  });

  it("are our own steps back for the router, which it still asks for by this name", () => {
    const asks = createRequire(join(APP, "../package.json")).resolve(
      "expo-router/build/fork/useLinking.js",
    );
    const name = "./createMemoryHistory";
    expect(readFileSync(asks, "utf8")).toContain(`require("${name}")`);
    const { filePath } = resolve(asks, name, "web");
    expect(filePath).toBe(join(APP, "platform/browser-steps.ts"));
    // Our file asks for the router's own by its whole name, and gets it.
    expect(resolve(filePath ?? "", "expo-router/build/fork/createMemoryHistory", "web")).toBe(
      asUsual,
    );
  });

  it("are the web's sibling of a file of ours, on the web alone and only where there is one", () => {
    const asks = join(APP, "event/a.tsx");
    expect(resolve(asks, "#src/push/push-native.ts", "web")).toEqual({
      type: "sourceFile",
      filePath: join(APP, "push/push-native.web.ts"),
    });
    expect(resolve(asks, "#src/push/push-native.ts", "ios")).toBe(asUsual);
    expect(resolve(asks, "#src/push/push-native.web.ts", "web")).toBe(asUsual);
    expect(resolve(asks, "#src/i18n/words.ts", "web")).toBe(asUsual);
    expect(resolve(asks, "expo-router", "web")).toBe(asUsual);
  });

  it("are the way back to Home for every page of operator mode, in the browser alone (T-803)", () => {
    const folder = join(APP, "../app");
    const pages = readdirSync(folder, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".tsx"))
      .map((file) => join(folder, file));
    const asked = (page: string, on: string) => resolve(`${folder}?ctx=0a1b`, page, on);
    const home = { type: "sourceFile", filePath: join(APP, "operator/OnPhones.tsx") };
    expect(existsSync(home.filePath)).toBe(true);
    // The frame of the events and the address that names none hold no work, and stay what they are.
    const kept = ["operator/_layout.tsx", "operator/index.tsx"].map((file) => join(folder, file));
    const work = pages.filter(
      (page) => page.startsWith(join(folder, "operator")) && !kept.includes(page),
    );
    expect(work.length).toBeGreaterThan(15);
    for (const page of pages) {
      expect(asked(page, "web"), page).toEqual(work.includes(page) ? home : asUsual);
      expect(asked(page, "ios"), page).toBe(asUsual);
      expect(asked(page, "android"), page).toBe(asUsual);
    }
  });
});
