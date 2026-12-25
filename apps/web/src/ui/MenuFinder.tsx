"use client";

import { useEffect, useRef, type KeyboardEvent, type RefObject } from "react";
import { Icon } from "#src/ui/Icon.tsx";
import { useShellMenu } from "#src/ui/shell-menu.ts";
import styles from "#src/ui/side-menu.module.css";

/** Ctrl K, or ⌘ K, by the key's letter; by its place on the keyboard while that types another alphabet. */
const asksToFind = ({ ctrlKey, metaKey, key, code }: globalThis.KeyboardEvent): boolean =>
  (ctrlKey || metaKey) && (/^[a-z]$/i.test(key) ? key.toLowerCase() === "k" : code === "KeyK");

/** Ctrl K goes to the field from anywhere on the page, but not from a drawer or a question that lies over it. */
function useFindKey(): void {
  const { find } = useShellMenu();
  useEffect(() => {
    const press = (pressed: globalThis.KeyboardEvent) => {
      if (!asksToFind(pressed) || pressed.defaultPrevented) {
        return;
      }
      if (document.querySelector("dialog[open]") === null) {
        pressed.preventDefault();
        find();
      }
    };
    document.addEventListener("keydown", press);
    return () => document.removeEventListener("keydown", press);
  }, [find]);
}

/** Letters typed before the page could listen still count: the browser has kept them in the field. */
function useEarlyText(field: RefObject<HTMLInputElement | null>, type: (text: string) => void) {
  const looked = useRef(false);
  useEffect(() => {
    if (looked.current) {
      return;
    }
    looked.current = true;
    const early = field.current?.value ?? "";
    if (early !== "") {
      type(early);
    }
  }, [field, type]);
}

/** The lines someone can press: the places found, and the step that looks further. */
const linesIn = (results: HTMLElement | null): HTMLElement[] =>
  results === null ? [] : [...results.querySelectorAll<HTMLElement>("a, button")];

/** In the results the arrows move, from the first one back up to the field, and Escape puts the menu back. */
export function moveInResults(
  pressed: KeyboardEvent<HTMLElement>,
  field: RefObject<HTMLInputElement | null>,
  clear: () => void,
): void {
  if (pressed.key === "Escape") {
    pressed.preventDefault();
    clear();
    field.current?.focus();
    return;
  }
  const step = { ArrowDown: 1, ArrowUp: -1 }[pressed.key];
  if (step === undefined) {
    return;
  }
  pressed.preventDefault();
  const lines = linesIn(pressed.currentTarget);
  const at = lines.findIndex((line) => line === document.activeElement) + step;
  (at < 0 ? field.current : lines[at])?.focus();
}

/**
 * What a key does in the search field: Enter opens the first result, the down arrow goes into them, and Escape empties
 * the field, so only the next Escape closes a phone's sheet.
 */
export function actOf(key: string, query: string): "open" | "down" | "empty" | null {
  switch (key) {
    case "Enter":
      return query.trim() === "" ? null : "open";
    case "Escape":
      return query === "" ? null : "empty";
    case "ArrowDown":
      return "down";
    default:
      return null;
  }
}

/**
 * The search over a menu. It finds pages by their names and by other words people use for them, in both languages; Enter
 * opens the first, the arrows go into the results and Escape clears it.
 */
export function MenuFinder({
  label,
  field,
  results,
  query,
  type,
  opened,
}: Readonly<{
  label: string;
  field: RefObject<HTMLInputElement | null>;
  /** The element the results are drawn in. */
  results: RefObject<HTMLElement | null>;
  query: string;
  type: (text: string) => void;
  opened?: (() => void) | undefined;
}>) {
  useFindKey();
  useEarlyText(field, type);
  const press = (pressed: KeyboardEvent<HTMLInputElement>) => {
    const act = pressed.nativeEvent.isComposing ? null : actOf(pressed.key, query);
    if (act === null) {
      return;
    }
    pressed.preventDefault();
    if (act === "empty") {
      type("");
      return;
    }
    const [first] = linesIn(results.current);
    if (act === "open") {
      first?.click();
    } else {
      first?.focus();
    }
  };
  return (
    <search aria-label={label} className={styles.finder}>
      <Icon name="search" />
      <input
        ref={field}
        type="search"
        aria-label={label}
        aria-keyshortcuts="Control+K Meta+K"
        placeholder={label}
        autoComplete="off"
        value={query}
        onFocus={opened}
        onKeyDown={press}
        onChange={(changed) => type(changed.currentTarget.value)}
      />
      <kbd dir="ltr" aria-hidden="true">
        Ctrl K
      </kbd>
    </search>
  );
}
