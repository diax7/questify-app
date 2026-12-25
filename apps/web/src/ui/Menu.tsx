"use client";

import {
  useEffect,
  useId,
  useRef,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { AppLink } from "#src/ui/AppLink.tsx";
import { Icon, type IconName } from "#src/ui/Icon.tsx";
import styles from "#src/ui/menu.module.css";

/** One line of a menu: something to do (`select`) or a page to open (`href`). */
export type MenuItem = Readonly<{
  label: string;
  /** Tells two lines of the same words apart. */
  id?: string;
  icon?: IconName;
  /** Its own sign instead of an icon: what the thing looks like where it stands. */
  sign?: ReactNode;
  /** Cannot be taken back, or takes something from a player: last in the menu, after a line, in red. It still asks first. */
  danger?: boolean;
  /** At the end of the line: an event's state, how many rows a filter leaves. */
  state?: ReactNode;
  /** One of several that exclude each other: whether it is the chosen one. */
  on?: boolean;
  /** The language a link opens the page in, when it is not this page's. */
  hrefLang?: string;
}> &
  (
    | Readonly<{
        select: () => void;
        href?: undefined;
        /** It changes nothing (it prints, copies, shows), so it stays in a row's menu where nothing can be changed. */
        reads?: boolean;
      }>
    | Readonly<{
        href: string;
        select?: undefined;
        /** The page behind it is only there to change something, so the line goes where nothing can be changed. */
        changes?: boolean;
      }>
  );

/** A menu's lines; one that is not for this person or this moment is left out (`allowed && {…}`), never greyed out. */
export type MenuItems = readonly (MenuItem | null | undefined | false)[];

/** Lines that belong together. A rule is drawn between sections, never around an empty one. */
export type MenuSection = Readonly<{
  /** Said over the lines, when their names do not say what they are (the names of other organizers). */
  label?: string | undefined;
  items: MenuItems;
  /** Stands in for the lines while there are none: they are being read, or could not be. */
  note?: string | undefined;
}>;

/** The space between the button and its menu, and the least space to the window's edge. */
const GAP = 4;
const EDGE = 8;
const LINE = 44;

const LINES = '[role^="menuitem"]';

const linesOf = (menu: HTMLElement | null): HTMLElement[] =>
  menu === null ? [] : [...menu.querySelectorAll<HTMLElement>(LINES)];

/** The line the menu opens on: the chosen one of a choice, and the first of any other menu. */
const firstLine = (menu: HTMLElement): HTMLElement | undefined =>
  linesOf(menu).find((line) => line.getAttribute("aria-checked") === "true") ?? linesOf(menu)[0];

/** Opens the menu under its button, their `side` edges in line, or above it when there is no room below. */
function placeMenu(button: HTMLElement, menu: HTMLElement, side: "start" | "end"): void {
  const box = button.getBoundingClientRect();
  const page = document.documentElement;
  const rtl = getComputedStyle(button).direction === "rtl";
  const toRight = page.clientWidth - box.right;
  const edge = rtl === (side === "end") ? box.left : toRight;
  const inset = `${Math.max(EDGE, Math.round(edge))}px`;
  const height = menu.querySelectorAll(`${LINES}, [data-says]`).length * LINE + 32;
  const below = page.clientHeight - box.bottom;
  const under = below >= height || below >= box.top;
  menu.style.setProperty("--menu-start", side === "start" ? inset : "auto");
  menu.style.setProperty("--menu-end", side === "end" ? inset : "auto");
  menu.style.setProperty("--menu-top", under ? `${Math.round(box.bottom + GAP)}px` : "auto");
  menu.style.setProperty(
    "--menu-bottom",
    under ? "auto" : `${Math.round(page.clientHeight - box.top + GAP)}px`,
  );
}

/** The line an arrow, Home or End goes to; undefined for any other key. */
function nextLine(key: string, lines: readonly HTMLElement[]): HTMLElement | undefined {
  const at = lines.indexOf(document.activeElement as HTMLElement);
  const steps: Readonly<Record<string, number>> = {
    ArrowDown: at + 1,
    ArrowUp: at < 0 ? -1 : at - 1,
    Home: 0,
    End: -1,
  };
  const step = steps[key];
  return step === undefined ? undefined : lines.at(step % Math.max(lines.length, 1));
}

export type MenuHandle = Readonly<{ id: string; button: RefObject<HTMLButtonElement | null> }>;

/** Ties a button to its `MenuPanel`: spread `trigger` on the button, hand `menu` to the panel, wrap both in one element. */
export function useMenu(): Readonly<{
  menu: MenuHandle;
  trigger: Readonly<{
    ref: RefObject<HTMLButtonElement | null>;
    popoverTarget: string;
    "aria-haspopup": "menu";
  }>;
}> {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  return {
    menu: { id, button },
    trigger: { ref: button, popoverTarget: id, "aria-haspopup": "menu" },
  };
}

type PanelProps = Readonly<{
  menu: MenuHandle;
  /** The menu's name for a screen reader. */
  name: string;
  /** What the menu is about, over its lines: always, or only on a phone, where the menu is far from its button. */
  title?: string | undefined;
  titleOn?: "phone" | "always";
  sections: readonly MenuSection[];
  /** The edge of the button the menu keeps in line with. */
  side?: "start" | "end";
  /** Runs each time the menu opens, for lines that are read then. */
  opened?: () => void;
}>;

/**
 * Lines that are read when the menu opens take the place of the one that says so, and the focus on that one goes with it:
 * the first of them takes it, so the arrows and Escape still work. Returns what the menu tells about opening and closing.
 */
function useFocusOnNewLines(
  panel: RefObject<HTMLElement | null>,
  sections: readonly MenuSection[],
): (open: boolean) => void {
  const isOpen = useRef(false);
  useEffect(() => {
    if (isOpen.current && panel.current !== null && document.activeElement === document.body) {
      firstLine(panel.current)?.focus();
    }
  }, [panel, sections]);
  return (open) => {
    isOpen.current = open;
  };
}

/**
 * The lines behind one button: a menu under the button, and on a phone a sheet from the bottom edge. Arrow keys move in
 * it, Escape closes it and gives the focus back. A line runs once the menu has closed and the focus is on its button
 * again, so a dialog it opens returns there.
 */
export function MenuPanel({
  menu,
  name,
  title,
  titleOn = "phone",
  sections,
  side = "end",
  opened,
}: PanelProps) {
  const panel = useRef<HTMLDivElement>(null);
  const setOpen = useFocusOnNewLines(panel, sections);
  const close = () => {
    panel.current?.hidePopover();
    menu.button.current?.focus();
  };
  return (
    <div
      ref={panel}
      id={menu.id}
      popover="auto"
      role="menu"
      tabIndex={-1}
      aria-label={name}
      className={styles.menu}
      onKeyDown={(pressed) => moveIn(panel.current, pressed, close)}
      onBeforeToggle={(change) => {
        if (change.newState === "open" && menu.button.current !== null) {
          placeMenu(menu.button.current, change.currentTarget, side);
        }
      }}
      onToggle={(change) => {
        setOpen(change.newState === "open");
        if (change.newState === "open") {
          firstLine(change.currentTarget)?.focus();
          opened?.();
        }
      }}
    >
      {title === undefined ? null : (
        <p
          className={titleOn === "always" ? styles.about : `${styles.about} ${styles.subject}`}
          aria-hidden="true"
          data-says=""
        >
          <bdi>{title}</bdi>
        </p>
      )}
      <Sections sections={sections} close={close} />
    </div>
  );
}

function moveIn(
  menu: HTMLElement | null,
  pressed: KeyboardEvent<HTMLDivElement>,
  close: () => void,
): void {
  if (pressed.key === "Escape") {
    pressed.preventDefault();
    close();
    return;
  }
  if (pressed.key === "Tab") {
    close();
    return;
  }
  const line = nextLine(pressed.key, linesOf(menu));
  if (line !== undefined) {
    pressed.preventDefault();
    line.focus();
  }
}

const isShown = (item: MenuItem | null | undefined | false): item is MenuItem =>
  item !== null && item !== undefined && item !== false;

function Sections({
  sections,
  close,
}: Readonly<{ sections: readonly MenuSection[]; close: () => void }>) {
  const filled = sections
    .map((section) => ({ ...section, lines: section.items.filter(isShown) }))
    .filter(({ lines, note }) => lines.length > 0 || note !== undefined);
  return filled.map(({ label, lines, note }, at) => (
    <div
      key={label ?? lines[0]?.label ?? note}
      role={label === undefined ? "none" : "group"}
      aria-label={label}
      className={at === 0 ? undefined : styles.section}
    >
      {label === undefined ? null : (
        <p className={styles.about} aria-hidden="true" data-says="">
          {label}
        </p>
      )}
      {lines.map((item) => (
        <MenuLine key={item.id ?? item.href ?? item.label} item={item} close={close} />
      ))}
      {lines.length === 0 ? (
        <div role="menuitem" aria-disabled="true" tabIndex={-1} className={styles.note}>
          {note}
        </div>
      ) : null}
    </div>
  ));
}

function MenuLine({ item, close }: Readonly<{ item: MenuItem; close: () => void }>) {
  const look = item.danger === true ? `${styles.line} ${styles.harm}` : styles.line;
  const content = (
    <>
      {item.on === undefined ? null : (
        <span className={styles.tick}>{item.on ? <Icon name="check" /> : null}</span>
      )}
      {item.icon === undefined ? item.sign : <Icon name={item.icon} />}
      <bdi className={styles.name}>{item.label}</bdi>
      {item.state}
    </>
  );
  if (item.href !== undefined) {
    return (
      <AppLink
        role="menuitem"
        tabIndex={-1}
        className={look}
        href={item.href}
        hrefLang={item.hrefLang}
        onClick={close}
      >
        {content}
      </AppLink>
    );
  }
  return (
    <button
      type="button"
      role={item.on === undefined ? "menuitem" : "menuitemradio"}
      aria-checked={item.on}
      tabIndex={-1}
      className={look}
      onClick={() => {
        close();
        item.select();
      }}
    >
      {content}
    </button>
  );
}
