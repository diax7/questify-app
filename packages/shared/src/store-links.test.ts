import { describe, expect, it } from "vitest";
import { storeLink } from "./store-links";

const APPLE = "https://apps.apple.com/sa/app/questify/id123";
const GOOGLE = "https://play.google.com/store/apps/details?id=sa.questify";

describe("a store page from the settings", () => {
  it.each([undefined, "", "  "])("is not there when the setting is %j", (value) => {
    expect(storeLink({ APP_STORE_URL: value }, "APP_STORE_URL")).toBeUndefined();
    expect(storeLink({ PLAY_STORE_URL: value }, "PLAY_STORE_URL")).toBeUndefined();
  });

  it("is kept when it is https on that store's own host", () => {
    const env = { APP_STORE_URL: APPLE, PLAY_STORE_URL: GOOGLE };
    expect(storeLink(env, "APP_STORE_URL")).toBe(APPLE);
    expect(storeLink(env, "PLAY_STORE_URL")).toBe(GOOGLE);
  });

  it.each([
    ["APP_STORE_URL", "http://apps.apple.com/app/id123", "an https link on apps.apple.com"],
    ["APP_STORE_URL", GOOGLE, "an https link on apps.apple.com"],
    ["APP_STORE_URL", "https://apps.apple.com.shop.test/app", "an https link on apps.apple.com"],
    ["APP_STORE_URL", "https://apps.apple.com@shop.test/app", "an https link on apps.apple.com"],
    ["PLAY_STORE_URL", APPLE, "an https link on play.google.com"],
    ["PLAY_STORE_URL", "market://details?id=sa.questify", "an https link on play.google.com"],
    ["PLAY_STORE_URL", "sa.questify", 'PLAY_STORE_URL "sa.questify" is not a URL'],
  ] as const)("refuses %s=%s, naming the setting", (name, value, message) => {
    expect(() => storeLink({ [name]: value }, name)).toThrow(name);
    expect(() => storeLink({ [name]: value }, name)).toThrow(message);
  });
});
