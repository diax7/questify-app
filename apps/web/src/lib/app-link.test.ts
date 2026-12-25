import { describe, expect, it } from "vitest";
import { appLink, rehearsalLink } from "#src/lib/app-link.ts";

describe("the addresses that open the app", () => {
  it.each([
    ["ar", "questify://ar/e/LANTERN"],
    ["en", "questify://en/e/LANTERN"],
  ] as const)("opens an event in the language of the page: %s", (language, address) => {
    expect(appLink("LANTERN", language)).toBe(address);
  });

  it("opens a rehearsal with its code as it is written, dash and capitals included", () => {
    expect(rehearsalLink("K7PM-2QXA")).toBe("questify://rehearsal/K7PM-2QXA");
  });
});
