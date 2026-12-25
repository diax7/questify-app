"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";
import { BACK_PRESSED } from "#src/lib/back-button.ts";

/** How many forms and guards on this page hold edits the server does not have. */
let holding = 0;

/** Whether anything on this page would be lost if it went away now. */
export const hasUnsaved = (): boolean => holding > 0;

/**
 * While `held`, this page is one that `hasUnsaved`. A form says so until the server has taken its edits, also while a
 * save is on its way: leaving asks nothing then, but a save that is refused leaves them nowhere but here.
 */
export function useHeldEdits(held: boolean): void {
  useEffect(() => {
    if (!held) {
      return undefined;
    }
    holding += 1;
    return () => {
      holding -= 1;
    };
  }, [held]);
}

const SETTLED = "questify:settled";

/** Before a page closes a drawer itself because what it is about was saved or is gone: whatever is typed there is over. */
export const settleDrawer = (): void => {
  window.dispatchEvent(new Event(SETTLED));
};

const PLAIN_LEFT_CLICK = (event: MouseEvent): boolean =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

/** Whether going from one path to another leaves the edits behind: `across` are the pages one draft lives on. */
export const leavesEdits = (from: string, to: string, across: readonly string[]): boolean =>
  from !== to && !(across.includes(from) && across.includes(to));

/**
 * While `dirty`, the browser asks before the tab closes or reloads, and the two ways of leaving inside the app are held
 * back and handed to `ask`, which gets the way to carry on once the person has chosen (FR-1757: asked to save or discard
 * when leaving with an edit that is not saved): a click on a link that leaves this page, and the browser's Back button.
 * A `page` is left when its path changes; a `drawer` lives in the address after the path, so any step back leaves it.
 * Sister pages that edit one draft together name their paths in `across`: going from one to the other leaves nothing.
 *
 * It returns `release`: call it before the page itself changes the address with the edits still in the form (a drawer
 * that closes because the person chose to discard), so that this one change passes without a question.
 */
export function useLeaveGuard(
  dirty: boolean,
  ask: (leave: () => void) => void,
  what: "page" | "drawer" = "page",
  across: readonly string[] = [],
): () => void {
  useHeldEdits(dirty);
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const released = useRef(false);
  const asking = useRef(ask);
  const sisters = useRef(across);
  /** The browser's own entry for the place the edits are in, to put it back when Back has already left it. */
  const place = useRef<Readonly<{ address: string; entry: unknown }> | null>(null);
  useEffect(() => {
    asking.current = ask;
    sisters.current = across;
  });
  useEffect(() => {
    place.current = { address: window.location.href, entry: window.history.state };
  }, [pathname, search]);
  useEffect(() => {
    released.current = false;
    if (!dirty) {
      return;
    }
    const hold = (leave: () => void): void =>
      asking.current(() => {
        released.current = true;
        leave();
      });
    const beforeUnload = (event: BeforeUnloadEvent): void => event.preventDefault();
    const onClick = (event: MouseEvent): void => {
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || link.target === "_blank") {
        return;
      }
      const url = new URL(link.href);
      const here = window.location;
      // Another site is left through the browser's own prompt (`beforeunload`); only this app's pages are held back here.
      const leaves =
        url.origin === here.origin && leavesEdits(here.pathname, url.pathname, sisters.current);
      if (event.defaultPrevented || !PLAIN_LEFT_CLICK(event) || !leaves) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      hold(() => router.push(`${url.pathname}${url.search}${url.hash}`));
    };
    const onBack = (event: Event): void => {
      const kept = place.current;
      if (released.current || kept === null) {
        return;
      }
      const from = new URL(kept.address).pathname;
      if (what === "page" && !leavesEdits(from, window.location.pathname, sisters.current)) {
        return;
      }
      // The browser has moved already. Keep the router from following, put the entry back, then ask.
      event.preventDefault();
      window.history.pushState(kept.entry, "", kept.address);
      hold(() => window.history.back());
    };
    const onSettled = (): void => {
      released.current ||= what === "drawer";
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", onClick, true);
    window.addEventListener(BACK_PRESSED, onBack);
    window.addEventListener(SETTLED, onSettled);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener(BACK_PRESSED, onBack);
      window.removeEventListener(SETTLED, onSettled);
    };
  }, [dirty, router, what]);
  return useCallback(() => {
    released.current = true;
  }, []);
}
