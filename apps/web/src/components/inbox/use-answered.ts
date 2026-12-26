"use client";

import { useEffect, useRef, useState } from "react";
import { settleDrawer } from "#src/lib/use-leave-guard.ts";
import { useToast } from "#src/ui/Toast.tsx";

/** What the list does once the server has taken an answer. */
export type Answered = Readonly<{
  /** What is said: "Reply sent". Left out when what comes next shows it by itself. */
  says?: string;
  /**
   * The request that takes the focus: the one after it, or the one before it when it was the last; null when none is
   * left. Left out when the answered one stays in the list: the focus goes back to what opened it.
   */
  next?: string | null;
  /**
   * What the drawer is about was saved or is gone, so nobody is asked about what is still typed in it. Every page whose
   * drawer can also delete says it: the question would come after the deletion.
   */
  settled?: boolean;
  /** What comes next, once the drawer is gone: the code that was just made. */
  after?: () => void;
}>;

/** The id of the button that opens or decides a request, by the request's key. */
export const actionId = (key: string): string => `act-${key}`;

/** The key that takes the place of `key` once it is gone from the list. */
export function afterGone(keys: readonly string[], key: string): string | null {
  const at = keys.indexOf(key);
  return at < 0 ? null : (keys[at + 1] ?? keys[at - 1] ?? null);
}

/** The key that takes the place of `key`, when the list may have lost it already: `before` is the list that still had it. */
export function afterLost(
  keys: readonly string[],
  key: string,
  before: readonly string[],
): string | null {
  const there = keys.includes(key) ? keys : before;
  return afterGone(
    there.filter((other) => other === key || keys.includes(other)),
    key,
  );
}

/**
 * Who comes after a request. While one is open the list is read again, and somebody else may have dealt with that one
 * meanwhile: its place is then the one it last had. `open` is the key of the request that is open or being answered.
 */
export function useNext(
  keys: readonly string[],
  open: string | null,
): (key: string) => string | null {
  const before = useRef(keys);
  useEffect(() => {
    if (open === null || keys.includes(open)) {
      before.current = keys;
    }
  });
  return (key) => afterLost(keys, key, before.current);
}

/** Puts the focus on the request with this key, or on the page's title when there is none. */
function focusOn(key: string | null): void {
  const next = key === null ? null : document.getElementById(actionId(key));
  (next ?? document.querySelector<HTMLElement>("main h1"))?.focus();
}

/**
 * After an answer the drawer goes first; then what happened is said and the next request takes the focus, or the page's
 * title when none is left. `open` is whether a drawer is still open, `close` how to close it.
 */
export function useAnswered(open: boolean, close: () => void): (answer: Answered) => void {
  const { say } = useToast();
  const [answer, setAnswer] = useState<Answered | null>(null);
  useEffect(() => {
    if (answer === null) {
      return;
    }
    if (open) {
      if (answer.settled === true) {
        settleDrawer();
      }
      close();
      return;
    }
    if (answer.says !== undefined) {
      say(answer.says);
    }
    if (answer.next !== undefined) {
      focusOn(answer.next);
    }
    answer.after?.();
    setAnswer(null);
    // `close` is a new function on every drawing; only the answer and the drawer's state start this.
  }, [answer, open, say]);
  return setAnswer;
}
