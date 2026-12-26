"use client";

import { useMemo, useRef, useState } from "react";
import { caughtUp, fellBehind } from "#src/lib/behind.ts";
import { isRefusal, type PostResult } from "#src/lib/post-json.ts";

/**
 * What one read of a page says about its age (`lib/behind.ts`): it falls behind with every change it hears of, and has
 * caught up when an answer that was asked for since is there. A read that has brought nothing yet holds nobody up, and a
 * refusal is an answer too: asking again would not change it.
 */
export function useBehind() {
  const [me] = useState(() => ({}));
  const shows = useRef(false);
  return useMemo(
    () => ({
      fell: (catchUp: () => Promise<void>): void => {
        if (shows.current) {
          fellBehind(me, catchUp);
        }
      },
      landed: (brought: boolean, result: PostResult): void => {
        shows.current ||= brought;
        if (brought || isRefusal(result)) {
          caughtUp(me);
        }
      },
      gone: (): void => {
        shows.current = false;
        caughtUp(me);
      },
    }),
    [me],
  );
}
