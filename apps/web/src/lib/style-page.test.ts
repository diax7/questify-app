import { EVENT_STYLES } from "@questify/shared";
import { expect, it } from "vitest";
import { pageOf } from "#src/lib/style-page.ts";

it("shows each style by a page of its own", () => {
  expect(Object.fromEntries(EVENT_STYLES.map((style) => [style.id, pageOf(style)]))).toEqual({
    lantern: "town",
    race: "podium",
    souk: "shop",
    calm: "places",
  });
});

it("shows the town for a style whose arrangement is retired", () => {
  const [lantern] = EVENT_STYLES;
  expect(lantern && pageOf({ ...lantern, preset: "gone" })).toBe("town");
});
