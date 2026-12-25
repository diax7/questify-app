"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { addressWith } from "#src/ui/address.tsx";

/**
 * The open tab of a page about one thing, kept in the address (`?tab=team`), so a reload and a link bring the same one.
 * The first tab stands for a plain address, and for a tab there is none of. Changing it reads nothing again.
 */
export function useTab<Key extends string>(
  keys: readonly [Key, ...Key[]],
): readonly [Key, (key: Key) => void] {
  const pathname = usePathname();
  const search = useSearchParams();
  const asked = search.get("tab");
  const open = keys.find((key) => key === asked) ?? keys[0];
  const show = (key: Key) =>
    window.history.replaceState(
      null,
      "",
      addressWith(pathname, search, { tab: key === keys[0] ? null : key }),
    );
  return [open, show];
}
