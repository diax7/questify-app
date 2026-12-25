import type { MessageKey } from "@questify/shared";
import type { Translate } from "#src/lib/language.ts";
import type { MenuPlace } from "#src/lib/menu-places.ts";
import type { IconName } from "#src/ui/Icon.tsx";
import type { PageTab } from "#src/ui/PageTabs.tsx";
import type { MenuGroup, MenuLink } from "#src/ui/SideMenu.tsx";

/*
 * One list of pages, one row each, draws a product's whole navigation: the menu, the tabs over a page's title and the
 * search. So they cannot disagree, and a new page is one more row. The event's list is `lib/dashboard-nav.ts`, the
 * console's `lib/console-nav.ts`.
 */

type Row = Readonly<{
  /** The page's path after the address its product or event starts at; "" is the first page. */
  slug: string;
  /** What follows `?view=` when one page has two places in the menu (the players, and the ones left out of the ranking). */
  view?: string;
  /** The page's name: on its tab and in the search, and in the menu when its link has no name of its own. */
  label: MessageKey;
  /** More words the search finds the page by, in both languages. Never shown. */
  also?: string;
}>;

/** A page with a link in the menu. */
export type LinkRow<Group extends string = string> = Row &
  Readonly<{
    /** null stands alone over the groups. */
    group: Group | null;
    icon: IconName;
    /** The link's name, when its tabs divide it further ("On site": Operators, Devices, Big screen). */
    menu?: MessageKey;
    /** The page's own name only makes sense on its tab ("All", "Events"): the search calls it by the link's name. */
    tabOnly?: true;
  }>;

/** A page without a link of its own: a tab beside its parent, or one that only the search or another page opens. */
export type TabRow = Row &
  Readonly<{
    /** The slug of the page whose link opens this one's family. */
    parent: string;
    /** Left out of the tabs: found by the search only, or (`address`) not offered at all while its address works. */
    away?: "search" | "address";
  }>;

export type MenuRow<Group extends string = string> = LinkRow<Group> | TabRow;

/** A menu's groups in their order, each with the name of its heading. */
export type MenuGroupNames = Readonly<Record<string, MessageKey>>;

/** How many things wait, by the place they wait on. A place that is not here has not been counted, or nothing waits. */
export type Waits = Readonly<Record<string, number>>;

export const isLink = <Group extends string>(row: MenuRow<Group>): row is LinkRow<Group> =>
  "group" in row;

/** The name of a place, under which its waiting things are counted: its slug, with its view when it has one. */
export const placeOf = ({ slug, view }: Pick<Row, "slug" | "view">): string =>
  view === undefined ? slug : `${slug}?view=${view}`;

/** The page's address after the one its product or event starts at. */
export const pathOf = (row: Pick<Row, "slug" | "view">): string => {
  const place = placeOf(row);
  return place === "" ? "" : `/${place}`;
};

/** The slug of the link that is lit while this page is open: its own, or its parent's. */
export function linkOf(rows: readonly MenuRow[], slug: string): string {
  const row = rows.find((page) => page.slug === slug);
  return row === undefined || isLink(row) ? slug : row.parent;
}

/** The places behind one link: its own page and the ones that belong to it. */
export const placesBehind = (rows: readonly MenuRow[], link: string): readonly string[] =>
  rows.filter((row) => (isLink(row) ? row.slug : row.parent) === link).map(placeOf);

/** How many things wait on these places together; on every counted place when none is named. */
export const waitingOn = (waits: Waits, places: readonly string[] = Object.keys(waits)): number =>
  places.reduce((sum, place) => sum + (waits[place] ?? 0), 0);

type Pages = Readonly<{
  /** The rows this person may open. */
  rows: readonly MenuRow[];
  /** The address the pages' paths follow. */
  base: string;
  t: Translate;
}>;

type Open = Readonly<{
  /** The slug of the open page. */
  open: string;
  /** The slug of the link that is lit (`linkOf` over every row, also those this person may not open). */
  lit: string;
  waits: Waits;
}>;

const nameOf = (link: LinkRow, t: Translate): string => t(link.menu ?? link.label);

/** The menu: the links that stand alone, then each group. A group of one link is that link, without a heading. */
export function menuGroups({
  rows,
  groups,
  base,
  t,
  open,
  lit,
  waits,
}: Pages & Open & Readonly<{ groups: MenuGroupNames }>): readonly MenuGroup[] {
  const linksOf = (group: string | null): readonly MenuLink[] =>
    rows
      .filter(isLink)
      .filter((link) => link.group === group)
      .map((link) => ({
        key: link.slug,
        href: `${base}${pathOf(link)}`,
        label: nameOf(link, t),
        icon: link.icon,
        current: link.slug === open ? "page" : link.slug === lit ? "within" : undefined,
        waiting: waitingOn(waits, placesBehind(rows, link.slug)),
      }));
  const alone = linksOf(null);
  return [
    ...(alone.length === 0 ? [] : [{ key: "alone", links: alone }]),
    ...Object.entries(groups).map(([key, name]) => {
      const links = linksOf(key);
      return { key, label: links.length < 2 ? undefined : t(name), links };
    }),
  ];
}

/** The tabs over a page, for `PageTabs`: its link's own page and the ones beside it. A page alone has none. */
export function menuTabs({
  rows,
  base,
  t,
  open,
  lit,
  view,
  waits,
}: Pages &
  Open &
  Readonly<{ /** What the address says after `?view=`. */ view: string | null }>): Readonly<{
  label: string;
  tabs: readonly PageTab[];
}> {
  const family = rows.filter((row) =>
    isLink(row) ? row.slug === lit : row.parent === lit && row.away === undefined,
  );
  const link = family.find(isLink);
  // An address of the link's own page (the event's preview) marks its tab; a page about one thing (`[id]`) marks none.
  const own = rows.find((row) => row.slug === open && !row.slug.includes("["));
  const at = own === undefined || isLink(own) || own.away === undefined ? open : own.parent;
  // An address with a view nobody knows is its plain page.
  const shown = family.find((row) => row.slug === at && row.view === view)?.view;
  return {
    label: link === undefined ? "" : nameOf(link, t),
    tabs: family.map((row) => {
      const count = waitingOn(waits, [placeOf(row)]);
      return {
        href: `${base}${pathOf(row)}`,
        label: t(row.label),
        current: row.slug === at && row.view === shown,
        waiting: count === 0 ? undefined : { count, says: t("studio.menu.waiting", { count }) },
      };
    }),
  };
}

/** What a page is called among the results: its own name, and beside it the name of the link its tab belongs to. */
function namesOf(row: MenuRow, link: LinkRow, t: Translate): Pick<MenuPlace, "label" | "within"> {
  const family = nameOf(link, t);
  return row === link && (link.menu === undefined || link.tabOnly === true)
    ? { label: family }
    : { label: t(row.label), within: family };
}

/** Every page the search can open: a page by its own name, a tab with the name of its link beside it. */
export function menuPlaces({ rows, base, t }: Pages): readonly MenuPlace[] {
  const links = rows.filter(isLink);
  return rows.flatMap((row): MenuPlace[] => {
    const link = isLink(row) ? row : links.find(({ slug }) => slug === row.parent);
    if (link === undefined || (!isLink(row) && row.away === "address")) {
      return [];
    }
    const path = pathOf(row);
    const names = namesOf(row, link, t);
    return [{ key: path, href: `${base}${path}`, icon: link.icon, also: row.also, ...names }];
  });
}
