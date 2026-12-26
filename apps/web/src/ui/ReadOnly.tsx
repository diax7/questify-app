"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { useRefresh } from "#src/lib/use-refresh.ts";

const ReadOnly = createContext(false);

/** Around pages on which this person can change nothing (`isReadOnly`). What stands around them says why. */
export function ReadOnlyScope({
  readOnly,
  children,
}: Readonly<{ readOnly: boolean; children: ReactNode }>) {
  useAskedAgain(readOnly);
  return <ReadOnly.Provider value={readOnly}>{children}</ReadOnly.Provider>;
}

/**
 * Somebody else opens what is closed here: Questify lifts the suspension, the owner accepts the documents. While it is
 * closed the server is asked again whenever this person opens another page or comes back to the tab, so nobody has to know
 * that a reload would help. Never by a timer: only what somebody does keeps their session alive (ADR-865).
 */
function useAskedAgain(readOnly: boolean): void {
  const { refresh } = useRefresh();
  const pathname = usePathname();
  const asked = useRef(pathname);
  useEffect(() => {
    const another = asked.current !== pathname;
    asked.current = pathname;
    if (readOnly && another) {
      refresh();
    }
  }, [readOnly, pathname, refresh]);
  useEffect(() => {
    if (!readOnly) {
      return undefined;
    }
    const shown = () => {
      if (document.visibilityState === "visible") {
        refresh();
      }
    };
    document.addEventListener("visibilitychange", shown);
    return () => document.removeEventListener("visibilitychange", shown);
  }, [readOnly, refresh]);
}

/** A part that is about something of its own, where the pages around it are not: the card of one event on Home. */
export function ReadOnlyPart({
  readOnly,
  children,
}: Readonly<{ readOnly: boolean; children: ReactNode }>) {
  return <ReadOnly.Provider value={readOnly}>{children}</ReadOnly.Provider>;
}

/**
 * Whether nothing can be changed here. What a change begins with asks for itself: a page's main action, a button that
 * `changes`, the lines of a menu, a form in a drawer, the save bar and a switch. So a page only asks for what it draws
 * beside them.
 */
export const useReadOnly = (): boolean => useContext(ReadOnly);

/** What changes something, or leads to the form that does. Where nothing can be changed it is not there. */
export function Changes({ children }: Readonly<{ children: ReactNode }>) {
  return useReadOnly() ? null : children;
}
