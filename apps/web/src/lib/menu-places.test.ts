import { describe, expect, it } from "vitest";
import { placesFor, type MenuPlace } from "#src/lib/menu-places.ts";

const place = (label: string, more: Partial<MenuPlace> = {}): MenuPlace => ({
  key: label,
  href: `/${label}`,
  label,
  icon: "compass",
  ...more,
});

const PLACES = [
  place("Overview"),
  place("Look", { within: "Design", also: "colour logo لون شعار" }),
  place("Layout", { within: "Design" }),
  place("Announcements", { also: "push notification إشعار" }),
  place("Rewards", { within: "Rewards shop", also: "stock مخزون" }),
  place("Winners and results", { also: "winner فائز" }),
  place("المهام"),
];

const found = (query: string) => placesFor(query, PLACES).map(({ label }) => label);

describe("placesFor", () => {
  it("finds nothing until something is typed", () => {
    expect([found(""), found("  ")]).toEqual([[], []]);
  });

  it("finds a page by its name, by what it stands in, and by other words in both languages", () => {
    expect(found("over")).toEqual(["Overview"]);
    expect(found("design")).toEqual(["Look", "Layout"]);
    expect([found("logo"), found("شعار"), found("مخزون"), found("فائز")]).toEqual([
      ["Look"],
      ["Look"],
      ["Rewards"],
      ["Winners and results"],
    ]);
    expect([found("مهام"), found("المهام")]).toEqual([["المهام"], ["المهام"]]);
  });

  it("finds another word from its first letter, also with the article typed before it", () => {
    expect([found("notif"), found("ification")]).toEqual([["Announcements"], []]);
    expect(found("الشعار")).toEqual(["Look"]);
  });

  it("puts names that start with the text first, then names that hold it, then the rest", () => {
    const places = [
      place("Help", { also: "logs" }),
      place("Admin log"),
      place("Log of changes"),
      place("Health", { also: "log" }),
    ];
    expect(placesFor("log", places).map(({ label }) => label)).toEqual([
      "Log of changes",
      "Admin log",
      "Help",
      "Health",
    ]);
  });

  it("stops at twelve", () => {
    expect(
      placesFor(
        "event",
        Array.from({ length: 30 }, (_, at) => place(`Event ${at}`)),
      ),
    ).toHaveLength(12);
  });
});
