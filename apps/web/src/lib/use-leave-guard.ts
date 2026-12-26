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

/** Holds a way of leaving back only while the edits are still there at that moment. */
const onlyWhile =
  <Leaving extends Event>(holds: () => boolean, hold: (event: Leaving) => void) =>
  (event: Leaving): void => {
    if (holds()) {
      hold(event);
    }
  };

const PLAIN_LEFT_CLICK = (event: MouseEvent): boolean =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

/** Whether going from one path to another leaves the edits behind: `across` are the pages one draft lives on. */
export const leavesEdits = (from: string, to: string, across: readonly string[]): boolean =>
  from !== to && !(across.includes(from) && across.includes(to));

type Address = Pick<URL, "pathname" | "search">;

/**
 * Whether a link leads away from what is typed in a drawer. What follows the path says which drawer is open, so a link
 * that only changes that leaves it as well: "Duplicate" in its own menu opens another one in its place.
 */
export const leavesDrawer = (from: Address, to: Address): boolean =>
  from.pathname !== to.pathname || from.search !== to.search;

/** Where a press on a link of this app goes in this tab; another site is left through the browser's own prompt. */
function pressedLink(event: MouseEvent): URL | undefined {
  const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
  const here = link instanceof HTMLAnchorElement && link.target !== "_blank";
  if (!here || event.defaultPrevented || !PLAIN_LEFT_CLICK(event)) {
    return undefined;
  }
  const url = new URL(link.href);
  return url.origin === window.location.origin ? url : undefined;
}

/**
 * While `dirty`, the browser asks before the tab closes or reloads, and the two ways of leaving inside the app are held
 * back and handed to `ask`, which gets the way to carry on once the person has chosen (FR-1757: asked to save or discard
 * when leaving with an edit that is not saved): a click on a link that leaves this page, and the browser's Back button.
 * A `page` is left when its path changes; a `drawer` lives in the address after the path, so any other address leaves it.
 * Sister pages that edit one draft together name their paths in `across`: going from one to the other leaves nothing.
 *
 * `holds` knows at once whether anything is unsaved, where `dirty` is only as new as the last drawing: a form that was
 * saved closes its drawer in the same breath, and the browser's step back arrives before the page is drawn again. The same
 * goes for the first letter typed, so the ways of leaving are always listened to and decided on when somebody leaves.
 *
 * It returns `release`: call it before the page itself changes the address with the edits still in the form (a drawer
 * that closes because the person chose to discard), so that this one change passes without a question.
 */
export function useLeaveGuard(
  dirty: boolean,
  ask: (leave: () => void) => void,
  what: "page" | "drawer" = "page",
  across: readonly string[] = [],
  holds?: () => boolean,
): () => void {
  useHeldEdits(dirty);
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const released = useRef(false);
  const asking = useRef(ask);
  const sisters = useRef(across);
  const unsaved = useRef(dirty);
  const still = useRef(holds);
  /** The browser's own entry for the place the edits are in, to put it back when Back has already left it. */
  const place = useRef<Readonly<{ address: string; entry: unknown }> | null>(null);
  useEffect(() => {
    asking.current = ask;
    sisters.current = across;
    unsaved.current = dirty;
    still.current = holds;
  });
  useEffect(() => {
    place.current = { address: window.location.href, entry: window.history.state };
  }, [pathname, search]);
  useEffect(() => {
    released.current = false;
  }, [dirty]);
  useEffect(() => {
    const hold = (leave: () => void): void =>
      asking.current(() => {
        released.current = true;
        leave();
      });
    const typed = (): boolean => still.current?.() ?? unsaved.current;
    const beforeUnload = onlyWhile(typed, (event: BeforeUnloadEvent) => event.preventDefault());
    const leaves = (to: URL): boolean =>
      what === "drawer"
        ? leavesDrawer(window.location, to)
        : leavesEdits(window.location.pathname, to.pathname, sisters.current);
    const onClick = onlyWhile(typed, (event: MouseEvent) => {
      const url = pressedLink(event);
      if (url === undefined || !leaves(url)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      hold(() => router.push(`${url.pathname}${url.search}${url.hash}`));
    });
    const onBack = onlyWhile(typed, (event: Event) => {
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
    });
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
  }, [router, what]);
  return useCallback(() => {
    released.current = true;
  }, []);
}
