import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CONSOLE_GROUPS,
  CONSOLE_PAGES,
  consolePageAt,
  consoleWaits,
} from "#src/lib/console-nav.ts";
import { translatorFor } from "#src/lib/language.ts";
import { placesFor } from "#src/lib/menu-places.ts";
import {
  isLink,
  linkOf,
  menuGroups,
  menuPlaces,
  menuTabs,
  pathOf,
  type Waits,
} from "#src/lib/menu-rows.ts";

const t = translatorFor("en");
const pages = { rows: CONSOLE_PAGES, base: "", t };

/** Every `page.tsx` of the console, by its folder after `console`. */
function consolePageFiles(): string[] {
  const root = join(import.meta.dirname, "../app/[lang]/console");
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name === "page.tsx")
    .map((entry) => relative(root, entry.parentPath).split(sep).join("/"));
}

describe("CONSOLE_PAGES", () => {
  it("has a row for every page of the console, and a page for every row", () => {
    const files = new Set(consolePageFiles());
    const slugs = new Set(CONSOLE_PAGES.map(({ slug }) => slug));
    expect([...files].filter((file) => !slugs.has(file))).toEqual([]);
    expect([...slugs].filter((slug) => !files.has(slug))).toEqual([]);
  });

  it("names each place once, and every other page belongs to a link", () => {
    const places = CONSOLE_PAGES.map(pathOf);
    expect(new Set(places).size).toBe(places.length);
    const links = new Set(CONSOLE_PAGES.filter(isLink).map(({ slug }) => slug));
    for (const row of CONSOLE_PAGES) {
      expect(isLink(row) || links.has(row.parent), row.slug).toBe(true);
    }
  });

  it("keeps its six groups in order, none longer than six links, no picture used twice", () => {
    const links = CONSOLE_PAGES.filter(isLink);
    const order: readonly (string | null)[] = Object.keys(CONSOLE_GROUPS);
    const at = links.map(({ group }) => order.indexOf(group));
    expect(at).toEqual(at.toSorted((one, other) => one - other));
    for (const group of order) {
      expect(links.filter((link) => link.group === group).length, String(group)).toBeLessThan(7);
    }
    expect(new Set(links.map(({ icon }) => icon)).size).toBe(links.length);
  });
});

describe("consolePageAt", () => {
  it("finds the row of a page, and of a page about one thing", () => {
    expect(consolePageAt("")).toBe("");
    expect(consolePageAt("/")).toBe("");
    expect(consolePageAt("/tickets")).toBe("tickets");
    expect(consolePageAt("/tickets/4f0c")).toBe("tickets/[ticketId]");
    expect(consolePageAt("/reports/player/4f0c/")).toBe("reports/[kind]/[targetId]");
    expect(consolePageAt("/events/4f0c")).toBe("events/[eventId]");
  });

  it("keeps an address nobody knows", () => {
    expect(consolePageAt("/nowhere/at/all")).toBe("nowhere/at/all");
  });
});

const menuAt = (path: string, waits: Waits = {}) => {
  const open = consolePageAt(path);
  const lit = linkOf(CONSOLE_PAGES, open);
  return menuGroups({ ...pages, groups: CONSOLE_GROUPS, open, lit, waits });
};

const litAt = (path: string) =>
  menuAt(path)
    .flatMap(({ links }) => links)
    .filter(({ current }) => current !== undefined)
    .map(({ key, current }) => [key, current]);

const tabsAt = (path: string, view: string | null = null) => {
  const open = consolePageAt(path);
  const lit = linkOf(CONSOLE_PAGES, open);
  return menuTabs({ ...pages, open, lit, view, waits: {} })
    .tabs.filter(({ current }, _at, tabs) => tabs.length > 1 || current)
    .map(({ href, current }) => [href, current]);
};

const found = (query: string) =>
  placesFor(query, menuPlaces(pages)).map(({ href, label }) => [href, label]);

describe("the console's menu", () => {
  it("folds every group, and lights one link on every page", () => {
    expect(menuAt("").every(({ label }) => label !== undefined)).toBe(true);
    expect(litAt("")).toEqual([["", "page"]]);
    expect(litAt("/events/4f0c")).toEqual([["organizers", "within"]]);
    expect(litAt("/numbers")).toEqual([["health", "within"]]);
  });

  it("puts sister pages in tabs, and none over a page about one thing", () => {
    expect(tabsAt("/activation", "addons")).toEqual([
      ["/activation", false],
      ["/activation?view=addons", true],
    ]);
    expect(tabsAt("/name-allow")).toEqual([
      ["/word-lists", false],
      ["/name-allow", true],
    ]);
    expect(tabsAt("/tickets/4f0c")).toEqual([]);
  });

  it("finds a page by its name, by another word for it, and in the other language", () => {
    expect(found("activation")[0]).toEqual(["/activation", t("console.queue")]);
    expect(found("audit")).toEqual([["/activity", t("hq.log")]]);
    expect(found("تذكرة").map(([href]) => href)).toEqual(["/tickets"]);
    expect(found("anti-cheat").map(([href]) => href)).toEqual(["/flags"]);
  });
});

const queue = (count: number) => ({ count, oldestAt: null });

describe("consoleWaits", () => {
  it("puts each queue on the page that works through it", () => {
    expect(
      consoleWaits({
        queues: {
          activation: queue(3),
          features: queue(1),
          invitations: queue(0),
          reports: { ...queue(7), urgent: 2 },
          flags: queue(4),
          tickets: queue(12),
          readiness: { ...queue(2), nextAt: null },
          content: queue(1),
        },
      }),
    ).toEqual({
      activation: 3,
      "activation?view=addons": 1,
      reports: 7,
      flags: 4,
      tickets: 12,
      readiness: 2,
      content: 1,
    });
  });

  it("leaves out what it cannot read, and a queue it does not know", () => {
    expect(consoleWaits(undefined)).toEqual({});
    expect(consoleWaits({ queues: "busy" })).toEqual({});
    expect(
      consoleWaits({ queues: { tickets: { count: "9" }, refunds: { count: 3 }, flags: null } }),
    ).toEqual({});
  });
});
