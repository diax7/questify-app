"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import { startBeat } from "#src/lib/beat.ts";
import { FROM_A_TIMER, requestJson } from "#src/lib/post-json.ts";

/** What the server could not say is asked for again this often, for five minutes. */
const AGAIN_MS = 15_000;
const TRIES = 20;

/** As long as the server itself waits for the event it draws a page of. */
const ANSWER_MS = 5_000;

/** Whether the server could draw this page now: it answers, and knows the person if the page is somebody's. */
async function canDraw(own: boolean): Promise<boolean> {
  const { ok, status } = await requestJson("GET", "/v1/staff/me", undefined, FROM_A_TIMER, {
    timeoutMs: ANSWER_MS,
  });
  return ok || (!own && status === 401);
}

/** Calls `again` a limited number of times while the page is looked at. Returns the way to stop. */
function keepTrying(again: () => void): () => void {
  let left = TRIES;
  return startBeat(() => {
    left -= 1;
    if (left >= 0) {
      again();
    }
  }, AGAIN_MS);
}

/**
 * Has the server draw the page again, and is the only way to do it. The server is asked first whether it answers: while
 * it is away, or once the session is over, the new page would be an error or the sign-in page, in place of what somebody
 * is typing. The page then stays as it is, and the question is asked again until there is an answer. `busy` lasts until
 * the new page is there. `own` is false where nobody has to be signed in, and nothing is typed. The question is asked
 * outside the transition: the browser's way to another page is one too, and would wait for the answer.
 */
export function useRefresh(own = true): Readonly<{ busy: boolean; refresh: () => void }> {
  const router = useRouter();
  const [drawing, start] = useTransition();
  const [asking, setAsking] = useState(0);
  const [owed, setOwed] = useState(false);
  const refresh = useCallback(() => {
    setAsking((questions) => questions + 1);
    void canDraw(own).then((there) => {
      setAsking((questions) => questions - 1);
      setOwed(!there);
      if (there) {
        start(() => router.refresh());
      }
    });
  }, [own, router]);
  useEffect(() => (owed ? keepTrying(refresh) : undefined), [owed, refresh]);
  return { busy: drawing || asking > 0, refresh };
}

/**
 * For a page the server could not read whole: `again` is for a press, with `busy` while it lasts. As long as something is
 * `unread` it also happens by itself, so a slow moment never leaves a page as it is until somebody reloads it.
 */
export function useReadAgain(
  unread: boolean,
  own = false,
): Readonly<{ busy: boolean; again: () => void }> {
  const { busy, refresh } = useRefresh(own);
  useEffect(() => (unread ? keepTrying(refresh) : undefined), [unread, refresh]);
  return { busy, again: refresh };
}
