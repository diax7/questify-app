"use client";

import { useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import { flushSync } from "react-dom";
import { asideOf, placeOver, scrollStep, type RowBox } from "#src/lib/drag-order.ts";

/** How near the window's top or bottom a held row makes the page scroll: past the header and the save bar. */
const EDGE = 120;
const SETTLE = { duration: 220, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)" } as const;

/** The rows of a list; an editor that is open between two of them is none. */
const rowsIn = (list: HTMLElement | null): HTMLElement[] =>
  [...(list?.querySelector("ol")?.children ?? [])].filter(
    (row): row is HTMLElement => row instanceof HTMLElement && row.dataset["editor"] === undefined,
  );

const topOf = (row: HTMLElement | null): number => row?.getBoundingClientRect().top ?? 0;

type Tops = ReadonlyMap<HTMLElement, number>;

const topsOf = (rows: readonly HTMLElement[]): Tops =>
  new Map(rows.map((row) => [row, topOf(row)]));

const boxOf = (row: HTMLElement): RowBox => {
  const { top, height } = row.getBoundingClientRect();
  return { top, height };
};

const still = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Lets a row slide from where it was seen last into the place it has now. */
function settle(row: HTMLElement, seenAt: number | undefined): void {
  row.style.translate = "";
  delete row.dataset["held"];
  const away = seenAt === undefined ? 0 : seenAt - topOf(row);
  if (away !== 0 && !still()) {
    row.animate([{ translate: `0 ${away}px` }, { translate: "0 0" }], SETTLE);
  }
}

/** A row in somebody's hand. */
type Held<Key> = {
  readonly key: Key;
  readonly from: number;
  readonly rows: readonly HTMLElement[];
  readonly boxes: readonly RowBox[];
  /** Where the pointer took it, in the window and down the page. */
  readonly startY: number;
  readonly startScroll: number;
  y: number;
  to: number;
  frame: number;
  readonly stop: () => void;
};

/** How far the held row has come, kept inside its list. */
function movedBy<Key>({ boxes, from, y, startY, startScroll }: Held<Key>): number {
  const own = boxes[from];
  const first = boxes[0];
  const last = boxes.at(-1);
  if (own === undefined || first === undefined || last === undefined) return 0;
  const far = y - startY + window.scrollY - startScroll;
  const lowest = last.top + last.height - own.top - own.height;
  return Math.min(Math.max(far, first.top - own.top), lowest);
}

/** Draws the row under the pointer and the others out of its way; the place it would take if let go now. */
function lay<Key>(held: Held<Key>): number {
  const { rows, boxes, from } = held;
  const moved = movedBy(held);
  const to = placeOver(boxes, from, moved);
  const aside = asideOf(boxes, from, to);
  for (const [index, row] of rows.entries()) {
    row.style.translate = `0 ${index === from ? moved : (aside[index] ?? 0)}px`;
  }
  return to;
}

type Hand<Key> = Readonly<{
  /** The held row may be over another place now. */
  follow: (held: Held<Key>) => void;
  /** Escape: the row goes back to where it was. */
  drop: () => void;
}>;

/** Takes hold of a row as the list stands. Near the window's edge the page rolls on under it, until `stop`. */
function hold<Key>(
  key: Key,
  { rows, from, y }: Readonly<{ rows: readonly HTMLElement[]; from: number; y: number }>,
  { follow, drop }: Hand<Key>,
): Held<Key> {
  const escape = (pressed: KeyboardEvent) => {
    if (pressed.key === "Escape") drop();
  };
  const held: Held<Key> = {
    key,
    from,
    rows,
    boxes: rows.map(boxOf),
    startY: y,
    startScroll: window.scrollY,
    y,
    to: from,
    frame: 0,
    stop: () => {
      cancelAnimationFrame(held.frame);
      window.removeEventListener("keydown", escape);
    },
  };
  const roll = () => {
    const step = scrollStep(held.y, window.innerHeight, EDGE);
    if (step !== 0) {
      window.scrollBy(0, step);
      follow(held);
    }
    held.frame = requestAnimationFrame(roll);
  };
  window.addEventListener("keydown", escape);
  held.frame = requestAnimationFrame(roll);
  return held;
}

/** Remembers where the rows were seen, and lets them slide from there once the list is drawn in its new order. */
function useSlide(list: RefObject<HTMLElement | null>) {
  const seen = useRef<Tops | null>(null);
  useLayoutEffect(() => {
    const tops = seen.current;
    if (tops === null) return;
    seen.current = null;
    for (const row of rowsIn(list.current)) settle(row, tops.get(row));
  });
  return (rows: readonly HTMLElement[]) => {
    seen.current = topsOf(rows);
  };
}

type Input<Key> = Readonly<{
  /** The element around the list. */
  list: RefObject<HTMLElement | null>;
  keys: readonly Key[];
  /** Puts an item at a place; called while it is still in the hand, each time it would take another. */
  move: (key: Key, place: number) => void;
  /** Closes what is open between the rows, before one of them is taken. */
  close?: () => void;
  /** The row was let go at another place than it was taken from: for an order that is saved then, and not on its way. */
  put?: (key: Key) => void;
}>;

/**
 * Carrying a row to another place with the mouse, a finger or a pen. The rows make way as it passes, and whoever follows
 * the order hears of every new place at once; letting go keeps it, Escape puts the row back. While a row is held the page
 * keeps drawing the old order (`order`), so the row in the hand is never taken out of the page.
 */
export function useCarry<Key extends string>({ list, keys, move, close, put }: Input<Key>) {
  const [frozen, setFrozen] = useState<readonly Key[] | null>(null);
  const hand = useRef<Held<Key> | null>(null);
  const slideFrom = useSlide(list);
  // Leaving the page with a row in the hand lets go of it.
  useLayoutEffect(() => () => hand.current?.stop(), []);

  const follow = (held: Held<Key>) => {
    const to = lay(held);
    if (to !== held.to) {
      held.to = to;
      move(held.key, to);
    }
  };
  const letGo = (back: boolean) => {
    const held = hand.current;
    if (held === null) return;
    held.stop();
    if (back && held.to !== held.from) move(held.key, held.from);
    slideFrom(held.rows);
    list.current?.removeAttribute("data-carrying");
    hand.current = null;
    setFrozen(null);
    if (!back && held.to !== held.from) put?.(held.key);
  };
  const take = (key: Key, grip: HTMLElement, y: number) => {
    const row = grip.closest("li");
    const before = topOf(row);
    flushSync(() => {
      close?.();
      setFrozen(keys);
    });
    // An editor that was open above it is gone now: the row stays under the pointer.
    window.scrollBy(0, topOf(row) - before);
    const rows = rowsIn(list.current);
    const from = rows.findIndex((other) => other === row);
    if (row === null || from === -1) {
      setFrozen(null);
      return;
    }
    list.current?.setAttribute("data-carrying", "");
    row.dataset["held"] = "";
    hand.current = hold(key, { rows, from, y }, { follow, drop: () => letGo(true) });
  };
  return {
    /** The order to draw. */
    order: frozen ?? keys,
    /** Goes on the row's handle. */
    grip: (key: Key) => ({
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        if (event.button !== 0 || hand.current !== null) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        take(key, event.currentTarget, event.clientY);
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        if (hand.current === null) return;
        hand.current.y = event.clientY;
        follow(hand.current);
      },
      onPointerUp: () => letGo(false),
      onPointerCancel: () => letGo(true),
    }),
    /** Called just before the order changes without a hand on it: the rows then slide to their new places. */
    slide: () => slideFrom(rowsIn(list.current)),
  };
}
