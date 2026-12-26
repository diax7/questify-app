"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { catchUpNow, isUpToDate, onBehind } from "#src/lib/behind.ts";
import { stepBack } from "#src/lib/step-back.ts";
import { AppLink, type AppLinkProps } from "#src/ui/AppLink.tsx";
import { useToast } from "#src/ui/Toast.tsx";

/** What an entry of the browser's history holds when a drawer was opened from its page, so closing it can step back. */
const FROM_PAGE = "questifyDrawer";

const openedHere = (entry: unknown): boolean =>
  typeof entry === "object" && entry !== null && FROM_PAGE in entry;

/**
 * What an entry keeps when its address turns to something else: that it was opened from its page. The marks the router
 * has put on it stay out, because the router follows only an entry without them, and the page would not change.
 */
export const turnedEntry = (entry: unknown): Readonly<Record<string, true>> | null =>
  openedHere(entry) ? { [FROM_PAGE]: true } : null;

/** How many parts of this page wait to open what the address asks for. */
let waiters = 0;

/**
 * Opens what `href` asks for over this page. A press while the last one still waits takes its place: a step of its own
 * would leave the drawer in the address after it was closed once.
 */
function openHere(href: string): void {
  if (waiters > 0) {
    window.history.replaceState(turnedEntry(window.history.state), "", href);
  } else {
    window.history.pushState({ [FROM_PAGE]: true }, "", href);
  }
}

/** This page's address with some of the values after the `?` changed; null takes one away. */
export function addressWith(
  pathname: string,
  current: URLSearchParams | Readonly<{ toString: () => string }>,
  changes: Readonly<Record<string, string | null>>,
): string {
  const next = new URLSearchParams(current.toString());
  for (const [name, value] of Object.entries(changes)) {
    if (value === null || value === "") {
      next.delete(name);
    } else {
      next.set(name, value);
    }
  }
  const query = next.toString();
  return query === "" ? pathname : `${pathname}?${query}`;
}

/**
 * What a page has open over it, kept in its address under these names: a link opens it, the browser's Back button closes
 * it, and a reload keeps it. Opening one thing closes the others. The change stays in the browser (the router's history
 * calls), so it is there at once and the page behind it is not read again. This is for a view, a day, a choice; a drawer is
 * opened by `useOpening`.
 */
export function useAddress<Name extends string>(names: readonly Name[]) {
  const pathname = usePathname();
  const search = useSearchParams();
  type Values = Readonly<Partial<Record<Name, string>>>;
  const hrefOf = (valueOf: (name: Name) => string | undefined): string =>
    addressWith(
      pathname,
      search,
      Object.fromEntries(names.map((name) => [name, valueOf(name) ?? null])),
    );
  const href = (values: Values): string => hrefOf((name) => values[name]);
  return {
    read: (name: Name): string | null => search.get(name),
    href,
    open: (values: Values) => openHere(href(values)),
    /** Shows something else in what is open already, without a step of its own in the browser's history. */
    turn: (values: Values) =>
      window.history.replaceState(turnedEntry(window.history.state), "", href(values)),
    close: () => {
      if (openedHere(window.history.state)) {
        stepBack();
      } else {
        window.history.replaceState(
          null,
          "",
          hrefOf(() => undefined),
        );
      }
    },
  };
}

/** A press is answered with a word when what it opens takes longer than this to come, and given up after that long. */
const SOON_MS = 400;
const LONGEST_MS = 15_000;

/**
 * Whether what the address asks for has to wait: it opens (`asked` was empty before) while the page still shows what was
 * there before a change made on it, and a form would start from that. The page is brought up to date at once, which takes a
 * moment; when that fails, `leave` takes the address back and it is said. What is open already never waits.
 */
function useWaiting(asked: string, leave: () => void): boolean {
  const { loading } = useToast();
  const upToDate = useSyncExternalStore(onBehind, isUpToDate, () => true);
  const [open, setOpen] = useState("");
  const waits = open === "" && asked !== "" && !upToDate;
  if (!waits && open !== asked) {
    setOpen(asked);
  }
  useEffect(() => {
    if (!waits) {
      return undefined;
    }
    let ends: ((there: boolean) => void) | undefined;
    let waiting = true;
    waiters += 1;
    const giveUp = () => {
      waiting = false;
      (ends ?? loading())(false);
      leave();
    };
    const soon = setTimeout(() => {
      ends = loading();
    }, SOON_MS);
    const late = setTimeout(giveUp, LONGEST_MS);
    void catchUpNow().then((there) => {
      if (waiting && !there) {
        giveUp();
      }
    });
    return () => {
      waiters -= 1;
      clearTimeout(soon);
      clearTimeout(late);
      if (waiting) {
        waiting = false;
        ends?.(true);
      }
    };
    // `leave` is a new function on every drawing; only the wait itself starts this.
  }, [waits, loading]);
  return waits;
}

/** `useAddress` for what holds a form or shows one thing of a list: it opens with what is there now, never with what was. */
export function useOpening<Name extends string>(names: readonly Name[]) {
  const address = useAddress(names);
  const asked = names.map((name) => address.read(name)).filter((value) => value !== null);
  const waits = useWaiting(asked.join(" "), address.close);
  return { ...address, read: (name: Name): string | null => (waits ? null : address.read(name)) };
}

const DRAWER = ["edit", "new"] as const;

/** The drawer of a list page: `?edit={id}` for one item, `?new=1` for a new one. */
export function useDrawerAddress() {
  const { read, href, open, turn, close } = useOpening(DRAWER);
  return {
    /** The item whose drawer is open. */
    editing: read("edit"),
    adding: read("new") !== null,
    editHref: (id: string) => href({ edit: id }),
    newHref: href({ new: "1" }),
    edit: (id: string) => open({ edit: id }),
    /** Shows another item in the drawer that is open, without a step of its own in the browser's history. */
    turnTo: (id: string) => turn({ edit: id }),
    add: () => open({ new: "1" }),
    close,
  };
}

/** A link that may only change what is after the `?` of this page: then it opens a drawer in place, and reads nothing. */
export function PlaceLink({ href, ...props }: AppLinkProps) {
  const pathname = usePathname();
  const here = href.split("?")[0] === pathname;
  const inPlace: Pick<AppLinkProps, "onNavigate"> = here
    ? {
        onNavigate: (event) => {
          event.preventDefault();
          openHere(href);
        },
      }
    : {};
  return <AppLink {...props} {...inPlace} href={href} />;
}
