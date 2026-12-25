"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { AppLink, type AppLinkProps } from "#src/ui/AppLink.tsx";

/** What an entry of the browser's history holds when a drawer was opened from its page, so closing it can step back. */
const FROM_PAGE = "questifyDrawer";

const openHere = (href: string) => window.history.pushState({ [FROM_PAGE]: true }, "", href);

const openedHere = (entry: unknown): boolean =>
  typeof entry === "object" && entry !== null && FROM_PAGE in entry;

/**
 * What an entry keeps when its address turns to something else: that it was opened from its page. The marks the router
 * has put on it stay out, because the router follows only an entry without them, and the page would not change.
 */
export const turnedEntry = (entry: unknown): Readonly<Record<string, true>> | null =>
  openedHere(entry) ? { [FROM_PAGE]: true } : null;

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
 * calls), so it is there at once and the page behind it is not read again.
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
        window.history.back();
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

const DRAWER = ["edit", "new"] as const;

/** The drawer of a list page: `?edit={id}` for one item, `?new=1` for a new one. */
export function useDrawerAddress() {
  const { read, href, open, turn, close } = useAddress(DRAWER);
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
