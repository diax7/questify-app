import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { routeForReferrer } from "#src/join/install-referrer.ts";
import { playInstallReferrer } from "#src/platform/play-install.ts";
import { playInstallReferrer as browserReferrer } from "#src/platform/play-install.web.ts";

const optional = vi.hoisted(() => vi.fn());
vi.mock("expo", () => ({ requireOptionalNativeModule: optional }));
vi.mock("react-native", () => ({ Platform: { OS: "android" } }));

describe("the event page and Play Install Referrer (FR-113)", () => {
  it("reads the event page's real Play link after Play decodes its outer query", async () => {
    const page = join(import.meta.dirname, "../../../web/src/lib/event-card.ts");
    const { playStoreLink } = await import(page);
    const url = new URL(
      playStoreLink("https://play.google.com/store/apps/details?id=sa.questify", "aB12cd"),
    );
    expect(url.search).toBe("?id=sa.questify&referrer=join%3DAB12CD");
    expect(routeForReferrer(url.searchParams.get("referrer"))).toBe("/join/AB12CD?via=link");
  });

  it.each(["abcd", "ABCDEF123456"])("accepts a single code %s", (code) => {
    expect(routeForReferrer(`join=${code}`)).toBe(`/join/${code.toUpperCase()}?via=link`);
  });

  it.each([
    null,
    undefined,
    {},
    ["join=ABCD"],
    "",
    "ABCD",
    "join=",
    "join=ABC",
    "join=ABCDEF1234567",
    "join=abcd\n",
    " join=ABCD",
    "join= ABCD",
    "join=AB-CD",
    "join=ABCD#top",
    "join=ABCD?via=qr",
    "join=/home",
    "join=أبجد",
    "join=ABCK",
    "join=ABCD&join=EFGH",
    "join=ABCD&join=ABCD",
    "track=1&join=ABCD",
    "join=ABCD&track=1",
    "join=ABCD&",
    "join=ABCD;",
    "join%3DABCD",
    "join=ABCD%26join%3DEF12",
    "join=ABCD%ZZ",
    "utm_source=google-play",
    "https://questify.nafes.com/ar/e/ABCD",
  ])("ignores anything else, including %j", (value) => {
    expect(routeForReferrer(value)).toBeNull();
  });
});

describe("the optional native reader", () => {
  it("reads only the Android application module, even with no push modules", async () => {
    const getInstallReferrerAsync = vi.fn(async () => "join=ABCD");
    optional.mockReset().mockReturnValue({ getInstallReferrerAsync });
    expect(await playInstallReferrer()).toBe("join=ABCD");
    expect(optional).toHaveBeenCalledExactlyOnceWith("ExpoApplication");
    expect(getInstallReferrerAsync).toHaveBeenCalledOnce();
  });
  it("tolerates older builds without the module or its referrer method", async () => {
    optional.mockReset().mockReturnValueOnce(null).mockReturnValueOnce({});
    expect(await playInstallReferrer()).toBeNull();
    expect(await playInstallReferrer()).toBeNull();
  });
  it("never loads native capabilities on iOS or web", async () => {
    optional.mockReset();
    expect(await playInstallReferrer("ios")).toBeNull();
    expect(await playInstallReferrer("web")).toBeNull();
    expect(await browserReferrer()).toBeNull();
    expect(optional).not.toHaveBeenCalled();
  });
});
