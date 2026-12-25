"use client";

import type { Language } from "@questify/shared";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { translatorFor } from "#src/lib/language.ts";
import { useMenuGroups } from "#src/lib/use-menu-groups.ts";
import { useWide } from "#src/lib/use-wide.ts";
import { AppLink } from "#src/ui/AppLink.tsx";
import { Icon, type IconName } from "#src/ui/Icon.tsx";
import { MenuFinder, moveInResults } from "#src/ui/MenuFinder.tsx";
import { MenuResults, type MenuSearch } from "#src/ui/MenuResults.tsx";
import { Waiting } from "#src/ui/PageTabs.tsx";
import { useShellMenu } from "#src/ui/shell-menu.ts";
import styles from "#src/ui/side-menu.module.css";

/** One line of the navigation. */
export type MenuLink = Readonly<{
  key: string;
  href: string;
  label: string;
  icon: IconName;
  /** `page` while its own page is open, `within` while one of the tabs beside that page is. */
  current?: "page" | "within" | undefined;
  /** How many things behind it wait for this person. */
  waiting?: number | undefined;
}>;

export type MenuGroup = Readonly<{
  key: string;
  /** The line that opens and closes the group. A group without one always stands. */
  label?: string | undefined;
  /** The label is only a heading: a short menu has nothing to fold. */
  fixed?: boolean;
  links: readonly MenuLink[];
}>;

type Props = Readonly<{
  language: Language;
  /** Stands over the menu: the event it belongs to. */
  top?: ReactNode;
  groups: readonly MenuGroup[];
  /** The name under which this browser keeps the groups a person opened and closed. */
  store: string;
  /** The groups open before that. A phone's sheet starts with the open page's group alone. */
  first?: readonly string[];
  search?: MenuSearch;
}>;

const NO_GROUPS: readonly string[] = [];

/**
 * The navigation of a dashboard: a column beside the page on a wide window, a sheet on a phone. Its groups fold, so only
 * what matters now stands open; a folded group shows how much waits inside it. While something is typed in the search,
 * what it finds stands in the menu's place. The organizer's menu and the console's are both this one, from their own rows.
 */
export function SideMenu({ language, top, groups, store, first = NO_GROUPS, search }: Props) {
  const t = translatorFor(language);
  const page = usePathname();
  const sheet = useShellMenu();
  const nav = useRef<HTMLElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState({ on: "", query: "" });
  // What was typed belongs to one visit: it is gone on the next page, and when the sheet opens again.
  const on = `${page} ${sheet.open}`;
  const query = typed.on === on ? typed.query : "";
  const type = (text: string) => setTyped({ on, query: text });
  useCurrentInView(nav, page);
  const searching = search !== undefined && query.trim() !== "";
  return (
    <>
      {top}
      {search === undefined ? null : (
        <MenuFinder
          label={search.label}
          field={field}
          results={nav}
          query={query}
          type={type}
          opened={search.opened}
        />
      )}
      <nav
        ref={nav}
        id="shell-navigation"
        aria-label={t("dashNav.main")}
        className={styles.menu}
        onKeyDown={
          searching ? (pressed) => moveInResults(pressed, field, () => type("")) : undefined
        }
      >
        {searching ? (
          <MenuResults
            language={language}
            query={query}
            search={search}
            field={field}
            clear={() => type("")}
          />
        ) : (
          <Groups language={language} groups={groups} store={store} first={first} page={page} />
        )}
      </nav>
    </>
  );
}

/**
 * On a wide window, brings the open page's link into sight when the page changes, and again while the menu settles
 * (its font, a link that arrives late), until the person moves in the menu themselves. A phone's sheet opens at its top.
 */
function useCurrentInView(nav: RefObject<HTMLElement | null>, page: string): void {
  const wide = useWide();
  useEffect(() => {
    const menu = nav.current;
    if (menu === null || !wide) {
      return undefined;
    }
    const reveal = () => {
      const link = menu.querySelector("[aria-current]");
      if (link === null || menu.clientHeight === 0) {
        return;
      }
      const frame = menu.getBoundingClientRect();
      const line = link.getBoundingClientRect();
      if (line.height > 0 && (line.top < frame.top || line.bottom > frame.bottom)) {
        menu.scrollTop += line.top - frame.top - (frame.height - line.height) / 2;
      }
    };
    reveal();
    const settling = new ResizeObserver(reveal);
    settling.observe(menu);
    for (const group of menu.children) {
      settling.observe(group);
    }
    const leave = () => settling.disconnect();
    const moves = ["wheel", "touchmove", "click", "keydown"] as const;
    for (const move of moves) {
      menu.addEventListener(move, leave, { passive: true });
    }
    return () => {
      leave();
      for (const move of moves) {
        menu.removeEventListener(move, leave);
      }
    };
  }, [nav, page, wide]);
}

function Groups({
  language,
  groups,
  store,
  first,
  page,
}: Readonly<{
  language: Language;
  groups: readonly MenuGroup[];
  store: string;
  first: readonly string[];
  page: string;
}>) {
  const wide = useWide();
  const current =
    groups.find(({ links }) => links.some((link) => link.current !== undefined))?.key ?? null;
  const { isOpen, toggle } = useMenuGroups({
    store,
    first: wide ? first : NO_GROUPS,
    current,
    page,
  });
  return groups.map((group) =>
    group.label === undefined || group.fixed === true ? (
      <div key={group.key} className={styles.group}>
        {group.label === undefined ? null : (
          <p className={styles.heading}>
            <bdi>{group.label}</bdi>
          </p>
        )}
        <Links language={language} links={group.links} />
      </div>
    ) : (
      <Folding
        key={group.key}
        language={language}
        label={group.label}
        links={group.links}
        open={isOpen(group.key)}
        toggle={() => toggle(group.key)}
      />
    ),
  );
}

function Folding({
  language,
  label,
  links,
  open,
  toggle,
}: Readonly<{
  language: Language;
  label: string;
  links: readonly MenuLink[];
  open: boolean;
  toggle: () => void;
}>) {
  const id = useId();
  const waiting = links.reduce((sum, link) => sum + (link.waiting ?? 0), 0);
  const here = links.some(({ current }) => current !== undefined);
  return (
    <div className={styles.group}>
      <button
        type="button"
        className={styles.fold}
        aria-expanded={open}
        aria-controls={id}
        data-here={here && !open}
        onClick={toggle}
      >
        <span className={styles.name}>{label}</span>
        {open ? null : <Waits language={language} count={waiting} />}
        <Icon name="chevron" />
      </button>
      <Links language={language} links={links} id={id} hidden={!open} />
    </div>
  );
}

const Waits = ({ language, count }: Readonly<{ language: Language; count: number }>) => (
  <Waiting count={count} says={translatorFor(language)("studio.menu.waiting", { count })} />
);

function Links({
  language,
  links,
  ...list
}: Readonly<{ language: Language; links: readonly MenuLink[]; id?: string; hidden?: boolean }>) {
  return (
    <ul className={styles.list} {...list}>
      {links.map(({ key, href, label, icon, current, waiting = 0 }) => (
        <li key={key}>
          <AppLink
            className={styles.link}
            href={href}
            aria-current={current === undefined ? undefined : current === "page" ? "page" : "true"}
          >
            <Icon name={icon} />
            <span className={styles.name}>{label}</span>
            <Waits language={language} count={waiting} />
          </AppLink>
        </li>
      ))}
    </ul>
  );
}
