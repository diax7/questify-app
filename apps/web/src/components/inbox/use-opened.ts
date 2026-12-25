"use client";

import { useEffect, useState } from "react";

/**
 * The row whose drawer is open, by the id in the address. It stays while its drawer is open, even when the list is read
 * again without it: somebody else may have dealt with it meanwhile, and what is being typed is not taken away.
 */
export function useOpened<Row extends Readonly<{ id: string }>>(
  rows: readonly Row[],
  id: string | null,
): Row | null {
  const found = id === null ? undefined : rows.find((row) => row.id === id);
  const [kept, setKept] = useState<Row | null>(null);
  useEffect(() => {
    if (found !== undefined) {
      setKept(found);
    }
  }, [found]);
  return found ?? (id !== null && kept?.id === id ? kept : null);
}

/** An address that names something the list does not hold (it was dealt with since) becomes the list's own again. */
export function useDropDeadLink(dead: boolean, close: () => void): void {
  useEffect(() => {
    if (dead) {
      close();
    }
    // `close` is a new function on every drawing; only the dead address starts this.
  }, [dead]);
}
