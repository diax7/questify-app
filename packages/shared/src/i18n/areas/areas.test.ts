import { describe, expect, it } from "vitest";
import { AREA_PREFIX, AREAS } from "#src/i18n/areas/index";
import { MESSAGES } from "#src/i18n/messages";

const areas = Object.entries(AREAS) as [keyof typeof AREAS, Record<string, unknown>][];

describe("the words of each area", () => {
  it.each(areas)("%s keeps its own prefix, so no two files hold the same key", (name, words) => {
    for (const key of Object.keys(words)) {
      expect(key.split(".")[0]).toBe(AREA_PREFIX[name]);
    }
  });

  it("gives every area a prefix of its own", () => {
    expect(new Set(Object.values(AREA_PREFIX)).size).toBe(areas.length);
  });

  it("reaches the app through the one list of messages", () => {
    for (const [, words] of areas) {
      for (const key of Object.keys(words)) expect(Object.hasOwn(MESSAGES, key)).toBe(true);
    }
  });
});
