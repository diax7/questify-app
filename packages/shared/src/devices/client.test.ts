import { describe, expect, it } from "vitest";
import { clientOf, deviceName } from "#src/devices/client";

const ANDROID =
  "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
const IPAD =
  "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const EDGE =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14.6; rv:131.0) Gecko/20100101 Firefox/131.0";
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0 Mobile/15E148 Safari/604.1";
const TV =
  "Mozilla/5.0 (SMART-TV; LINUX; Tizen 7.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/6.0 TV Safari/537.36";

describe("clientOf", () => {
  it.each([
    [ANDROID, "Chrome on Android", "Chrome على Android"],
    [IPAD, "Safari on iPadOS", "Safari على iPadOS"],
    [EDGE, "Edge on Windows", "Edge على Windows"],
    [MAC, "Firefox on macOS", "Firefox على macOS"],
    [IPHONE, "Chrome on iOS", "Chrome على iOS"],
    [TV, "Samsung Internet on a TV", "Samsung Internet على تلفاز"],
  ])("names a browser and a system, never a version or a model (%#)", (agent, en, ar) => {
    expect(clientOf(agent)).toBe(en);
    expect(clientOf(agent, "en")).toBe(en);
    expect(clientOf(agent, "ar")).toBe(ar);
  });

  it("names the one it knows, and is empty when it knows neither", () => {
    expect(clientOf("Mozilla/5.0 (X11; Linux x86_64)")).toBe("Linux");
    expect(clientOf("Mozilla/5.0 (SMART-TV; Web0S)", "ar")).toBe("تلفاز");
    expect(clientOf("Firefox/131.0", "ar")).toBe("Firefox");
    for (const agent of [undefined, null, "", "curl/8.4.0", "x".repeat(500)]) {
      expect(clientOf(agent, "ar")).toBe("");
    }
  });

  it("never repeats what the browser sent", () => {
    expect(clientOf('<b>Chrome/1</b> on "Windows" evil', "en")).toBe("Chrome on Windows");
  });
});

describe("deviceName", () => {
  it("says that a device is unknown, in the reader's language", () => {
    expect(deviceName(ANDROID, "ar")).toBe("Chrome على Android");
    expect(deviceName(null, "ar")).toBe("جهاز غير معروف");
    expect(deviceName("curl/8.4.0", "en")).toBe("Unknown device");
  });
});
