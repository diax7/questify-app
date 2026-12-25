import { describe, expect, it } from "vitest";
import { translatorFor } from "#src/lib/language.ts";
import {
  linkOf,
  menuGroups,
  menuPlaces,
  menuTabs,
  pathOf,
  placeOf,
  placesBehind,
  waitingOn,
  type MenuRow,
  type Waits,
} from "#src/lib/menu-rows.ts";

/** A small product with every kind of row. */
const ROWS: readonly MenuRow[] = [
  { slug: "", group: null, icon: "overview", label: "studio.menu.overview" },
  { slug: "quests", group: "build", icon: "compass", label: "quests.title", also: "task مهمة" },
  { slug: "codes", parent: "quests", label: "studio.menu.codes" },
  { slug: "maps", group: "build", icon: "map", label: "maps.page.title" },
  {
    slug: "inbox",
    group: "run",
    icon: "inbox",
    menu: "inbox.title",
    label: "studio.list.all",
    tabOnly: true,
  },
  { slug: "help", parent: "inbox", label: "studio.menu.support" },
  { slug: "players", group: "other", icon: "users", label: "studio.menu.players" },
  { slug: "players", view: "excluded", parent: "players", label: "studio.menu.notRanked" },
  { slug: "awards", group: "other", icon: "award", menu: "rewards.title", label: "nav.rewards" },
  { slug: "setup", parent: "", away: "search", label: "setup.title" },
  { slug: "quests/[questId]", parent: "quests", away: "address", label: "quests.title" },
];
const GROUPS = {
  build: "studio.menu.build",
  run: "studio.menu.run",
  other: "studio.menu.reports",
} as const;

const t = translatorFor("en");
const pages = { rows: ROWS, base: "/en/here", t };

const menuAt = (open: string, waits: Waits = {}) =>
  menuGroups({ ...pages, groups: GROUPS, open, lit: linkOf(ROWS, open), waits });

const lineOf = (menu: ReturnType<typeof menuAt>, key: string) =>
  menu.flatMap(({ links }) => links).find((link) => link.key === key);

const tabsAt = (open: string, view: string | null = null, waits: Waits = {}) =>
  menuTabs({ ...pages, open, lit: linkOf(ROWS, open), view, waits });

describe("a page's place", () => {
  it("is its path, with its view when one page has two places", () => {
    expect(ROWS.slice(0, 2).map(pathOf)).toEqual(["", "/quests"]);
    expect(placeOf({ slug: "players", view: "excluded" })).toBe("players?view=excluded");
    expect(pathOf({ slug: "players", view: "excluded" })).toBe("/players?view=excluded");
  });

  it("lights the parent's link for a tab, and itself for any other page", () => {
    expect(linkOf(ROWS, "codes")).toBe("quests");
    expect(linkOf(ROWS, "setup")).toBe("");
    expect(linkOf(ROWS, "maps")).toBe("maps");
    expect(linkOf(ROWS, "unknown")).toBe("unknown");
  });
});

describe("menuGroups", () => {
  it("keeps the order of the groups, and draws one with a single link without a heading", () => {
    expect(menuAt("").map(({ key, label, links }) => [key, label, links.length])).toEqual([
      ["alone", undefined, 1],
      ["build", t("studio.menu.build"), 2],
      ["run", undefined, 1],
      ["other", t("studio.menu.reports"), 2],
    ]);
  });

  it("has no line of its own for links that stand alone when there are none", () => {
    const rows = ROWS.filter(({ slug }) => slug !== "");
    const menu = menuGroups({ ...pages, rows, groups: GROUPS, open: "", lit: "", waits: {} });
    expect(menu.map(({ key }) => key)).toEqual(["build", "run", "other"]);
  });

  it("tells the open page from the link whose tab or inner page is open", () => {
    expect(lineOf(menuAt("quests"), "quests")?.current).toBe("page");
    expect(lineOf(menuAt("codes"), "quests")?.current).toBe("within");
    expect(lineOf(menuAt("quests/[questId]"), "quests")?.current).toBe("within");
    expect(lineOf(menuAt("codes"), "maps")?.current).toBeUndefined();
  });

  it("puts on a link what waits on its page and on its tabs, each thing once", () => {
    const menu = menuAt("", { help: 3, players: 2, "players?view=excluded": 1, "": 5 });
    expect(lineOf(menu, "inbox")?.waiting).toBe(3);
    expect(lineOf(menu, "players")?.waiting).toBe(3);
    expect(lineOf(menu, "")?.waiting).toBe(5);
    expect(lineOf(menu, "quests")?.waiting).toBe(0);
  });
});

describe("what waits", () => {
  it("is added up over the places behind a link, or over everything that was counted", () => {
    const waits = { help: 4, players: 2 };
    expect(placesBehind(ROWS, "inbox")).toEqual(["inbox", "help"]);
    expect(waitingOn(waits, placesBehind(ROWS, "inbox"))).toBe(4);
    expect(waitingOn(waits, ["maps"])).toBe(0);
    expect(waitingOn(waits)).toBe(6);
  });
});

const shown = (open: string, view?: string) =>
  tabsAt(open, view).tabs.map(({ href, current }) => [href.slice(pages.base.length), current]);

describe("menuTabs", () => {
  it("shows the whole family on each of its pages, without what only an address opens", () => {
    expect(shown("quests")).toEqual([
      ["/quests", true],
      ["/codes", false],
    ]);
    expect(shown("codes")).toEqual([
      ["/quests", false],
      ["/codes", true],
    ]);
    expect(tabsAt("codes").label).toBe(t("quests.title"));
    expect(tabsAt("help").label).toBe(t("inbox.title"));
  });

  it("tells two tabs of one page apart by the view, and takes an unknown view as the plain page", () => {
    expect(shown("players", "excluded")).toEqual([
      ["/players", false],
      ["/players?view=excluded", true],
    ]);
    expect(shown("players", "nobody-knows")).toEqual([
      ["/players", true],
      ["/players?view=excluded", false],
    ]);
  });

  it("puts each number on the tab it waits on", () => {
    const { tabs } = tabsAt("inbox", null, { help: 3 });
    expect(tabs.map(({ waiting }) => waiting?.count)).toEqual([undefined, 3]);
  });
});

describe("menuPlaces", () => {
  const places = menuPlaces(pages);
  const placed = (path: string) => places.find(({ key }) => key === path);

  it("names a tab beside its link, and a page whose own name says nothing alone by its link", () => {
    expect(placed("/codes")).toMatchObject({
      label: t("studio.menu.codes"),
      within: t("quests.title"),
      icon: "compass",
      href: "/en/here/codes",
    });
    expect(placed("/inbox")?.label).toBe(t("inbox.title"));
    expect(placed("/inbox")).not.toHaveProperty("within");
    expect(placed("/awards")).toMatchObject({
      label: t("nav.rewards"),
      within: t("rewards.title"),
    });
  });

  it("offers a page only the search opens, and never one that only its address opens", () => {
    expect(placed("/setup")).toBeDefined();
    expect(placed("/quests/[questId]")).toBeUndefined();
  });

  it("offers nothing whose link this person does not have", () => {
    const rows = ROWS.filter(({ slug }) => slug !== "quests");
    expect(menuPlaces({ ...pages, rows }).map(({ key }) => key)).not.toContain("/codes");
  });
});
