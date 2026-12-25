"use client";

import type { Language } from "@questify/shared";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";
import { WEB_ART } from "#src/lib/art-names.ts";
import { translatorFor } from "#src/lib/language.ts";
import { ArtImage } from "#src/ui/ArtImage.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { OfflineStrip } from "#src/ui/OfflineStrip.tsx";
import { usePageHeading } from "#src/ui/page-heading.ts";
import { ShellMenuContext, type ShellMenu } from "#src/ui/shell-menu.ts";
import { useTooltipEscape } from "#src/ui/tooltip-escape.ts";
import styles from "#src/ui/shell.module.css";

/** The id a `MenuCount` in the top bar's Menu button takes, so the number is that button's description. */
export const MENU_COUNT_ID = "menu-count";

type Props = Readonly<{
  language: Language;
  /** Which part of Questify it is, for the top bar's look. */
  area: string;
  brand: ReactNode;
  /** After the logo on a window without the column: what the pages are about (the open event), or null. */
  about: ReactNode;
  /** At the end of the top bar: the account's menu, or the language switch of a page nobody signs in to. */
  topEnd: ReactNode;
  /** The navigation, or null for a page without one. */
  nav: ReactNode;
  /** What waits in the navigation, inside the Menu button (`MenuCount`). */
  menuCount: ReactNode;
  /** Under the page: the public pages' links. */
  foot: ReactNode;
  /** A bar at the bottom edge of a phone, for the pages someone switches between all evening. */
  bar: ReactNode;
  /** What stands behind the page's own name in the browser's tab. */
  site: string;
  narrow: boolean;
  entrance: boolean;
  children: ReactNode;
}>;

/**
 * The parts of the shell that move. On a narrow window the navigation opens as a sheet under the top bar, with the page
 * beneath it inert, and takes the focus. It closes on Escape, on a press of any link in it (the open page's own link
 * included, which changes nothing in the address) and when the page changes in any other way; however it closes, the
 * focus goes back to the control that opened it. On a wide window the navigation is a column that is always shown.
 */
export function ShellFrame({
  language,
  area,
  brand,
  about,
  topEnd,
  nav,
  menuCount,
  foot,
  bar,
  site,
  narrow,
  entrance,
  children,
}: Props) {
  const t = translatorFor(language);
  const { menu, opener, menuButton, sheet, close } = useSheet();
  usePageHeading("main", site, opener);
  useTooltipEscape();
  const hasMenu = nav !== null;
  return (
    <ShellMenuContext.Provider value={menu}>
      <div className={styles.shell} data-entrance={entrance} data-area={area}>
        <a className={styles.skip} href="#main">
          {t("dashNav.skip")}
        </a>
        <header className={styles.top}>
          {hasMenu ? (
            <button
              ref={menuButton}
              type="button"
              className={styles.menuButton}
              aria-expanded={menu.open}
              aria-controls="shell-drawer"
              aria-describedby={MENU_COUNT_ID}
              onClick={(pressed) => menu.toggle(pressed.currentTarget)}
            >
              <Icon name="menu" />
              <span className={styles.menuWord}>{t("dashNav.menu")}</span>
              {menuCount}
            </button>
          ) : null}
          {brand}
          {about}
          <div className={styles.topEnd}>{topEnd}</div>
        </header>
        <OfflineStrip language={language} />
        <div className={styles.body}>
          {hasMenu ? (
            <div
              ref={sheet}
              id="shell-drawer"
              className={menu.open ? styles.sideOpen : styles.side}
              {...(menu.open && { role: "region", "aria-label": t("dashNav.menu"), tabIndex: -1 })}
              onClick={(pressed) => closeOnLink(pressed, close)}
            >
              {nav}
            </div>
          ) : null}
          <main id="main" className={styles.main} inert={menu.open}>
            <div className={narrow ? `${styles.content} ${styles.narrow}` : styles.content}>
              {entrance ? <Entry>{children}</Entry> : children}
            </div>
          </main>
        </div>
        {foot}
        {bar}
      </div>
    </ShellMenuContext.Provider>
  );
}

function closeOnLink(pressed: MouseEvent<HTMLElement>, close: () => void): void {
  if (pressed.target instanceof Element && pressed.target.closest("a") !== null) {
    close();
  }
}

/** Whether the sheet is open, what opened it, and every way it closes. */
function useSheet(): Readonly<{
  menu: ShellMenu;
  opener: RefObject<HTMLElement | null>;
  menuButton: RefObject<HTMLButtonElement | null>;
  sheet: RefObject<HTMLDivElement | null>;
  close: () => void;
}> {
  const [open, setOpen] = useState(false);
  // The shell stays while its pages change, so a page change closes the sheet (a full load used to).
  const pathname = usePathname();
  const [sheetFor, setSheetFor] = useState(pathname);
  if (sheetFor !== pathname) {
    setSheetFor(pathname);
    setOpen(false);
  }
  const menuButton = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const menu = useMemo<ShellMenu>(
    () => ({
      open,
      toggle: (from) => {
        opener.current = from;
        setOpen((now) => !now);
      },
      find: () => {
        const field = sheet.current?.querySelector<HTMLInputElement>('input[type="search"]');
        if (field === undefined || field === null) {
          return;
        }
        if (field.offsetWidth === 0) {
          const focused = document.activeElement;
          opener.current =
            focused instanceof HTMLElement && focused !== document.body
              ? focused
              : menuButton.current;
          // Within the press: a phone brings its keyboard only for a field that takes the focus right there.
          flushSync(() => setOpen(true));
        }
        field.focus();
        field.select();
      },
    }),
    [open],
  );
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && sheet.current?.contains(document.activeElement) === false) {
      // The live event's Menu button is the last thing on the page: without this the next Tab would leave it.
      sheet.current.focus();
    }
    if (wasOpen.current && !open) {
      opener.current?.focus();
    }
    wasOpen.current = open;
  }, [open]);
  useEffect(() => (open ? closesOn(close) : undefined), [open, close]);
  return { menu, opener, menuButton, sheet, close };
}

/** Closes the sheet on Escape and when the window becomes wide enough for the column; returns the way to stop. */
function closesOn(close: () => void): () => void {
  const press = (pressed: KeyboardEvent) => {
    // The first Escape in the search clears it, and one in an open menu closes that menu. Only an unused one counts here.
    if (pressed.key === "Escape" && !pressed.defaultPrevented) {
      close();
    }
  };
  // A phone turned sideways or a window widened shows the column instead; the page must not stay inert then.
  const wide = window.matchMedia("(min-width: 64rem)");
  const widened = () => {
    if (wide.matches) {
      close();
    }
  };
  document.addEventListener("keydown", press);
  wide.addEventListener("change", widened);
  return () => {
    document.removeEventListener("keydown", press);
    wide.removeEventListener("change", widened);
  };
}

function Entry({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className={styles.pass}>
      <div className={styles.miniature} aria-hidden="true">
        <ArtImage src={WEB_ART["scene-gate"]} fetchPriority="high" />
      </div>
      <div className={styles.passBody}>{children}</div>
    </div>
  );
}
