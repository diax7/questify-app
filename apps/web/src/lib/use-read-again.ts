"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useTransition } from "react";
import { startBeat } from "#src/lib/beat.ts";

/** What the server could not read is asked for again this often, for five minutes. */
const AGAIN_MS = 15_000;
const TRIES = 20;

/**
 * Has the server draw the page again: `again` for a press, with `busy` while it does. As long as something on the page
 * is `unread` it also happens by itself, so a slow moment never leaves a page as it is until somebody reloads it.
 */
export function useReadAgain(unread: boolean): Readonly<{ busy: boolean; again: () => void }> {
  const router = useRouter();
  const [busy, start] = useTransition();
  useEffect(() => {
    let left = TRIES;
    return unread
      ? startBeat(() => {
          left -= 1;
          if (left >= 0) {
            router.refresh();
          }
        }, AGAIN_MS)
      : undefined;
  }, [unread, router]);
  return { busy, again: useCallback(() => start(() => router.refresh()), [router]) };
}
