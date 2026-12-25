import { afterEach, describe, expect, it, vi } from "vitest";
import { openUpdate, waysToStore } from "#src/platform/update.ts";
import * as web from "#src/platform/update.web.ts";

const openURL = vi.hoisted(() => vi.fn<(url: string) => Promise<void>>());
vi.mock("react-native", () => ({ Linking: { openURL }, Platform: { OS: "android" } }));
vi.mock("expo-constants", () => ({
  default: { expoConfig: { android: { package: "app.test" } } },
}));

const IOS = "https://apps.apple.com/app/id123";
const ANDROID = "https://play.google.com/store/apps/details?id=other";
const refusal = (ios: string | null, android: string | null) => ({
  minimumVersion: "2.0.0",
  stores: { ios, android },
});

afterEach(() => {
  vi.unstubAllGlobals();
  openURL.mockReset();
});

describe("the way to the store on a phone", () => {
  it("is the server's link first, then the app's own page in the Play Store", () => {
    expect(waysToStore(refusal(IOS, ANDROID), "android", "app.test")).toEqual([
      ANDROID,
      "market://details?id=app.test",
      "https://play.google.com/store/apps/details?id=app.test",
    ]);
    expect(waysToStore(refusal(IOS, null), "android", null)).toEqual([]);
  });

  it("is never missing on an iPhone, which cannot know its own number in the store", () => {
    expect(waysToStore(refusal(IOS, ANDROID), "ios", "app.test")).toEqual([IOS]);
    expect(waysToStore(refusal(null, ANDROID), "ios", "app.test")).toEqual([
      "https://apps.apple.com/",
    ]);
  });

  it("goes on to the next one when the phone cannot open it, and never fails", async () => {
    openURL.mockRejectedValueOnce(new Error("no Play Store")).mockResolvedValueOnce();
    await openUpdate(refusal(null, null), undefined);
    expect(openURL.mock.calls.flat()).toEqual([
      "market://details?id=app.test",
      "https://play.google.com/store/apps/details?id=app.test",
    ]);
    openURL.mockRejectedValue(new Error("nothing opens"));
    await expect(openUpdate(refusal(null, ANDROID), undefined)).resolves.toBeUndefined();
  });
});

const PAGE = "https://fair.test/play/event/1/ranking";

/** A page with its own memory; `memory` replaces parts of it. `loads` are the addresses it was opened at again. */
const page = (memory?: Partial<Storage>) => {
  const kept = new Map<string, string>();
  const location = { href: PAGE, reload: vi.fn(), replace: vi.fn<(address: string) => void>() };
  vi.stubGlobal("location", location);
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => kept.set(key, value),
    ...memory,
  });
  return { location, loads: location.replace.mock.calls };
};

describe("the update in the browser", () => {
  it("loads the page again by itself once for each version, so a server that still refuses cannot make it loop", () => {
    const { loads } = page();
    web.updateAtOnce(refusal(null, null), PAGE);
    web.updateAtOnce(refusal(null, null), PAGE);
    expect(loads).toEqual([[PAGE]]);
    web.updateAtOnce({ ...refusal(null, null), minimumVersion: "3.0.0" }, PAGE);
    expect(loads).toHaveLength(2);
  });

  it("does not load by itself where it could not remember that it did", () => {
    const { loads } = page({
      setItem: () => {
        throw new Error("blocked");
      },
    });
    web.updateAtOnce(refusal(null, null), PAGE);
    vi.stubGlobal("sessionStorage", undefined);
    web.updateAtOnce(refusal(null, null), PAGE);
    expect(loads).toEqual([]);
  });

  it("loads whenever the person asks", async () => {
    const { loads } = page();
    await web.openUpdate(refusal(null, null), PAGE);
    await web.openUpdate(refusal(null, null), PAGE);
    expect(loads).toHaveLength(2);
  });

  it("opens the page the person was on, though the router has changed the address since", async () => {
    const { location, loads } = page();
    location.href = `${PAGE}#top`;
    const address = web.addressNow();
    location.href = "https://fair.test/play/?eventId=1";
    await web.openUpdate(refusal(null, null), address);
    expect(loads).toEqual([[PAGE]]);
    await web.openUpdate(refusal(null, null), undefined);
    expect(location.reload).toHaveBeenCalledTimes(1);
  });
});
