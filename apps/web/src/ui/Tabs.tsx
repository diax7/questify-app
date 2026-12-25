"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { AppLink } from "#src/ui/AppLink.tsx";
import styles from "#src/ui/surface.module.css";

export type TabItem = Readonly<{
  key: string;
  label: ReactNode;
  current: boolean;
  /** A tab that opens a page; otherwise `select` switches the view in place. */
  href?: string;
  select?: () => void;
  /** A button tab that cannot be pressed for now, for example while a change it would hide is waiting. */
  disabled?: boolean;
}>;

const OPEN = '[aria-current="page"], [aria-pressed="true"]';

/** Moves the row sideways, and nothing but the row, until its open tab is in the middle: the one before and after it are in sight. */
function showOpen(row: HTMLElement): void {
  const tab = row.querySelector(OPEN)?.getBoundingClientRect();
  if (tab !== undefined) {
    const { left, right } = row.getBoundingClientRect();
    row.scrollLeft += (tab.left + tab.right - left - right) / 2;
  }
}

/** Keeps the open tab in sight, also when the numbers beside the names come a moment later, or the phone is turned. */
function useOpenInSight(open: string | undefined) {
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const tabs = row.current;
    if (tabs === null) {
      return undefined;
    }
    const watch = new ResizeObserver(() => showOpen(tabs));
    [tabs, ...tabs.children].forEach((part) => watch.observe(part));
    return () => watch.disconnect();
  }, [open]);
  return row;
}

/**
 * A row of tabs that scrolls sideways on a phone, with its open tab in sight. Link tabs mark the open page with
 * `aria-current`; button tabs mark the shown view with `aria-pressed`, since the panels stay ordinary page content (it is
 * not the ARIA tab pattern, which would need a panel per tab and arrow keys).
 */
export function Tabs({ label, items }: Readonly<{ label: string; items: readonly TabItem[] }>) {
  const row = useOpenInSight(items.find((item) => item.current)?.key);
  return (
    <nav ref={row} className={styles.tabs} aria-label={label}>
      {items.map((item) =>
        item.href === undefined ? (
          <button
            key={item.key}
            type="button"
            className={styles.tab}
            onClick={item.select}
            disabled={item.disabled === true}
            aria-pressed={item.current}
          >
            {item.label}
          </button>
        ) : (
          <AppLink
            key={item.key}
            className={styles.tab}
            href={item.href}
            {...(item.current ? { "aria-current": "page" as const } : {})}
          >
            {item.label}
          </AppLink>
        ),
      )}
    </nav>
  );
}
