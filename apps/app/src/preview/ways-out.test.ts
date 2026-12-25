import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DIRECTION_KEY } from "#src/i18n/preference.ts";
import { applyDirectionForNextLaunch, restartApp } from "#src/i18n/native.web.ts";
import { memoryStorage } from "#src/preview/storage.ts";

const { say } = vi.hoisted(() => ({ say: vi.fn() }));
// `expo-localization` loads React Native, which only a bundler can read.
vi.mock("expo-localization", () => ({ getLocales: () => [] }));
vi.mock("#src/preview/start.ts", () => ({ preview: { say } }));

afterEach(() => vi.unstubAllGlobals());

const ROOT = join(import.meta.dirname, "..", "..");

const sources = ["src", "app"].flatMap((folder) =>
  readdirSync(join(ROOT, folder), { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && /(?<!\.test)\.tsx?$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))
    .map((file) => ({ path: relative(ROOT, file), text: readFileSync(file, "utf8") })),
);

/**
 * The live phone cannot act for anybody because `phone.ts` replaces, before the app starts, what an app acts with in a
 * browser: `fetch` and the two storages. The browser is told the same by the page's policy, so a way out that is not
 * replaced would not leak; it would break the preview. A new one is therefore a decision, taken here.
 */
describe("the ways out of the app in a browser", () => {
  it("are the ones the live phone replaces", () => {
    expect(sources.length).toBeGreaterThan(300);
    const others =
      /\b(XMLHttpRequest|WebSocket|EventSource|sendBeacon|indexedDB|document\.cookie|cookieStore|BroadcastChannel|SharedWorker|new Worker|serviceWorker)\b/;
    expect(sources.filter(({ text }) => others.test(text)).map(({ path }) => path)).toEqual([]);
  });

  it("are looked up when they are used, never kept from before the phone started", () => {
    const kept =
      /^(?:export )?(?:const|let)\b.*=\s*(?:globalThis\.|window\.)?(?:fetch|localStorage|sessionStorage)\b\s*[;.]/m;
    expect(sources.filter(({ text }) => kept.test(text)).map(({ path }) => path)).toEqual([]);
  });
});

describe("a language chosen on the live phone", () => {
  it("is told to the dashboard, which starts the phone again; the page never reloads itself", () => {
    const reload = vi.fn();
    vi.stubGlobal("location", { reload, pathname: "/play/event/e", search: "?preview=1&lang=en" });
    vi.stubGlobal("localStorage", memoryStorage({ [DIRECTION_KEY]: "en" }));
    applyDirectionForNextLaunch("ar");
    void restartApp();
    expect(say.mock.calls).toEqual([[{ type: "language", language: "ar" }]]);
    expect(reload).not.toHaveBeenCalled();
  });
});
