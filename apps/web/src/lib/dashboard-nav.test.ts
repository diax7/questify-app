import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import {
  EVENT_GROUPS,
  EVENT_PAGES,
  OPEN_GROUPS,
  eventPlaceIn,
  pagesFor,
  type EventPageGates,
  visitGates,
} from "#src/lib/dashboard-nav.ts";
import { translatorFor } from "#src/lib/language.ts";
import { placesFor } from "#src/lib/menu-places.ts";
import { isLink, linkOf, menuGroups, menuPlaces, menuTabs, pathOf } from "#src/lib/menu-rows.ts";

const ALL: EventPageGates = {
  owner: true,
  invitations: true,
  bigScreen: true,
  codes: true,
  souvenirs: true,
};
const NONE: EventPageGates = {
  owner: false,
  invitations: false,
  bigScreen: false,
  codes: false,
  souvenirs: false,
};
const t = translatorFor("en");
const paths = (rows: ReturnType<typeof pagesFor>) => rows.map(pathOf);

describe("eventPlaceIn", () => {
  it("finds the event and the whole path of its page", () => {
    expect(eventPlaceIn("/organizers/o1/events/e1")).toEqual({ eventId: "e1", slug: "" });
    expect(eventPlaceIn("/organizers/o1/events/e1/")).toEqual({ eventId: "e1", slug: "" });
    expect(eventPlaceIn("/organizers/o1/events/e1/quests")).toEqual({
      eventId: "e1",
      slug: "quests",
    });
    expect(eventPlaceIn("/organizers/o1/events/e1/analytics/report")).toEqual({
      eventId: "e1",
      slug: "analytics/report",
    });
  });

  it("is null outside an event", () => {
    expect(eventPlaceIn("/organizers/o1/events")).toBeNull();
    expect(eventPlaceIn("/organizers/o1/events/new")).toBeNull();
    expect(eventPlaceIn("/organizers/o1/team")).toBeNull();
    expect(eventPlaceIn("")).toBeNull();
  });
});

/** Every `page.tsx` of an event, by its path after the event's; a folder in brackets, `(design)`, is not in the address. */
function eventPageFiles(): string[] {
  const root = join(import.meta.dirname, "../app/[lang]/organizers/[organizerId]/events/[eventId]");
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name === "page.tsx")
    .map((entry) =>
      relative(root, entry.parentPath)
        .split(sep)
        .filter((part) => part !== "" && !part.startsWith("("))
        .join("/"),
    );
}

describe("EVENT_PAGES", () => {
  it("has a row for every page of an event, and a page for every row", () => {
    const files = new Set(eventPageFiles());
    const slugs = new Set(EVENT_PAGES.map((row) => row.slug));
    expect([...files].filter((file) => !slugs.has(file))).toEqual([]);
    expect([...slugs].filter((slug) => !files.has(slug))).toEqual([]);
  });

  it("names each place once, and every tab belongs to a link", () => {
    const places = EVENT_PAGES.map(pathOf);
    expect(new Set(places).size).toBe(places.length);
    const links = new Set(EVENT_PAGES.filter(isLink).map((row) => row.slug));
    for (const row of EVENT_PAGES) {
      expect(isLink(row) || links.has(row.parent), row.slug).toBe(true);
    }
  });

  it("stays at 19 links in the order of its groups, each with a picture of its own", () => {
    const groups = EVENT_PAGES.filter(isLink).map((row) => row.group);
    expect(groups).toHaveLength(19);
    expect(new Set(EVENT_PAGES.filter(isLink).map(({ icon }) => icon)).size).toBe(19);
    const order: readonly (string | null)[] = [null, ...Object.keys(EVENT_GROUPS)];
    expect(groups.map((group) => order.indexOf(group))).toEqual(
      groups.map((group) => order.indexOf(group)).toSorted((a, b) => a - b),
    );
  });
});

/** The menu of the event "here" for a Questify admin who holds a grant. */
const visit = (kind: "view" | "edit", eventId = "here") =>
  visitGates({ support: [{ grantId: "g", eventId, expiresAt: "", kind }] }, "here");

describe("pagesFor", () => {
  it("leaves out what is not this person's or not open to this event", () => {
    const all = paths(pagesFor(ALL));
    const few = paths(pagesFor(NONE));
    expect(all.filter((path) => !few.includes(path))).toEqual([
      "/features",
      "/codes",
      "/invitations",
      "/big-screen",
      "/souvenirs",
    ]);
  });

  it("lists for a Questify admin on a visit only what the server shows one", () => {
    expect(visitGates({}, "here")).toEqual({ codes: true, souvenirs: true, invitations: true });
    expect(visit("edit")).toEqual({ codes: true, souvenirs: false, invitations: false });
    expect(visit("view")).toEqual({ codes: false, souvenirs: false, invitations: false });
    expect(visit("view", "another").codes).toBe(true);
  });
});

const tabRow = (open: string, gates: EventPageGates = ALL) =>
  menuTabs({
    rows: pagesFor(gates),
    base: "",
    t,
    open,
    lit: linkOf(EVENT_PAGES, open),
    view: null,
    waits: {},
  }).tabs;
const tabsAt = (open: string, gates: EventPageGates = ALL) =>
  tabRow(open, gates).map(({ href }) => href);

describe("the event's menu and tabs", () => {
  it("draws the overview first, and a group of one link without a heading", () => {
    const menu = menuGroups({
      rows: pagesFor(ALL),
      groups: EVENT_GROUPS,
      base: "",
      t,
      open: "",
      lit: "",
      waits: {},
    });
    expect(menu.map(({ key, label }) => [key, label !== undefined])).toEqual([
      ["alone", false],
      ["build", true],
      ["invite", false],
      ["run", true],
      ["rewards", true],
      ["reports", true],
    ]);
  });

  it("puts the sister pages over each of them", () => {
    const quests = ["/quests", "/community", "/codes"];
    expect(tabsAt("quests")).toEqual(quests);
    expect(tabsAt("codes")).toEqual(quests);
    expect(tabsAt("inbox")).toEqual(["/inbox", "/help", "/flags", "/submissions"]);
    expect(tabsAt("players")).toEqual(["/players", "/awards", "/players?view=excluded"]);
    expect(tabsAt("preview")).toEqual(["/design", "/layout", "/texts"]);
    // The preview is the look seen on the phone: its tab is the one that is marked.
    expect(tabRow("preview").find(({ current }) => current)?.href).toBe("/design");
    // Details and Features are two lines of the menu: each stands alone, and a row of one tab is not drawn (`PageTabs`).
    expect(tabsAt("details")).toEqual(["/details"]);
    expect(tabsAt("features")).toEqual(["/features"]);
    // A page this person may not open still shows where it would stand.
    expect(tabsAt("big-screen", NONE)).toEqual(["/operators", "/devices"]);
  });
});

const found = (query: string, gates: EventPageGates = ALL) =>
  placesFor(query, menuPlaces({ rows: pagesFor(gates), base: "", t })).map(({ href }) => href);

describe("the search over an event's pages", () => {
  it("finds a tab by its name and by a word that means it, in both languages", () => {
    expect(found("QR")).toContain("/codes");
    expect(found("logo")[0]).toBe("/design");
    expect(found("مخزون")).toEqual(["/rewards"]);
    expect(found("exclusion")).toEqual(["/players?view=excluded"]);
    expect(found("steps")).toEqual(["/setup"]);
  });

  it("leaves out what this person cannot open", () => {
    expect(found("features", NONE)).toEqual([]);
    expect(found("projector", NONE)).toEqual([]);
    expect(found("projector")).toEqual(["/big-screen"]);
  });
});

describe("OPEN_GROUPS", () => {
  it("opens what matters at each point of an event's life", () => {
    expect(OPEN_GROUPS.draft).toEqual(["build", "invite", "rewards"]);
    expect(OPEN_GROUPS.scheduled).toEqual(OPEN_GROUPS.draft);
    expect(OPEN_GROUPS.live).toEqual(["run"]);
    expect(OPEN_GROUPS.ended).toEqual(["rewards", "reports"]);
  });
});
