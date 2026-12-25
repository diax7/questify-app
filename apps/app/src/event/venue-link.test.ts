import { describe, expect, it } from "vitest";
import { mapsOf, venueLink } from "#src/event/venue-link.ts";

const VENUE = "حديقة الملك سلمان,\n Gate 4 & 5";
const WORDS =
  "%D8%AD%D8%AF%D9%8A%D9%82%D8%A9%20%D8%A7%D9%84%D9%85%D9%84%D9%83%20%D8%B3%D9%84%D9%85%D8%A7%D9%86%2C%20Gate%204%20%26%205";

describe("the link to a venue", () => {
  it("is a page on the web in a browser, where a phone's own link does nothing", () => {
    expect(venueLink(VENUE, mapsOf("web"))).toBe(
      `https://www.google.com/maps/search/?api=1&query=${WORDS}`,
    );
    expect(mapsOf("windows")).toBe("web");
  });

  it("opens the maps app of a phone", () => {
    expect(venueLink(VENUE, mapsOf("ios"))).toBe(`https://maps.apple.com/?q=${WORDS}`);
    expect(venueLink(VENUE, mapsOf("android"))).toBe(`geo:0,0?q=${WORDS}`);
  });

  it("carries only the words, whatever stands in them", () => {
    const link = new URL(venueLink("A&query=B#c?d", "web"));
    expect([...link.searchParams.entries()]).toEqual([
      ["api", "1"],
      ["query", "A&query=B#c?d"],
    ]);
    expect(link.hash).toBe("");
  });
});
