"use client";

import { useEffect, useRef, useState } from "react";
import { pathAfterLanguage } from "#src/lib/language.ts";
import { heldFragment, holdFragment } from "#src/lib/link-memory.ts";

export type FragmentLink = Readonly<{
  id: number;
  token: string | undefined;
  isCurrent: () => boolean;
}>;

/**
 * Takes a private fragment out of the address at once. The router's note of the page stays with this entry of the
 * history, or Back would change the address and not the page. It listens only after the page's first effects, so it is
 * told the short address right after them: with its next change it writes the address it knows.
 */
function dropFragment(address: string) {
  window.history.replaceState(window.history.state, "", address);
  queueMicrotask(() => window.history.replaceState(null, "", address));
}

/**
 * Key the form by id so each pasted link gets fresh fields, notices and request state. Consume private
 * fragments in place; the same page finds the one read here when it is opened again. A survey link instead
 * keeps its fragment for reloads. Check isCurrent before submitting or redirecting, including the interval
 * before the browser delivers a hashchange.
 */
export function useFragmentLink(
  parse: (hash: string) => string | undefined,
  policy: "consume" | "retain" = "consume",
): FragmentLink | null {
  const [link, setLink] = useState<FragmentLink | null>(null);
  const revision = useRef(0);
  const address = useRef("");
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    const read = () => {
      const { hash: own, pathname, search } = window.location;
      const page = pathAfterLanguage(pathname);
      const hash = own === "" ? heldFragment(page) : own;
      const token = parse(hash);
      if (policy === "consume") {
        holdFragment(page, hash);
        if (own !== "") dropFragment(pathname + search);
      }
      address.current = window.location.href;
      const id = ++revision.current;
      setLink({
        id,
        token,
        isCurrent: () =>
          mounted.current && revision.current === id && window.location.href === address.current,
      });
    };
    const change = (event: HashChangeEvent) => {
      // Ignore superseded events and keep the shell's skip link from resetting an open form.
      if (event.newURL !== window.location.href) return;
      if (window.location.hash === "#main") {
        window.history.replaceState(null, "", address.current);
        return;
      }
      read();
    };
    // Strict Mode repeats setup after the first read has already removed the fragment.
    if (revision.current === 0) read();
    window.addEventListener("hashchange", change);
    return () => {
      mounted.current = false;
      window.removeEventListener("hashchange", change);
    };
  }, [parse, policy]);
  return link;
}

/** Reading a link counts against its open limit. Do it once per keyed view, including in Strict Mode. */
export function useReadLink(link: FragmentLink, read: (token: string | undefined) => void) {
  const taken = useRef(false);
  useEffect(() => {
    if (taken.current || !link.isCurrent()) return;
    taken.current = true;
    read(link.token);
  }, [link, read]);
}
