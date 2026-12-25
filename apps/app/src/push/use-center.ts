import type { NotificationItem } from "@questify/shared";
import { useCallback, useRef, useState } from "react";
import { api } from "#src/api/app-session.ts";
import { useFresh, usePull, type Pull } from "#src/api/use-fresh.ts";
import { useBusy } from "#src/auth/use-sign-in.ts";
import { appendRows, mergeFirstPage, withRead, type CenterList } from "#src/push/center.ts";
import { fetchCenterPage, markNotificationsRead } from "#src/push/push-api.ts";
import { setUnread, setUnreadIfRead } from "#src/push/unread-store.ts";

export type Center = Pull &
  Readonly<{
    /** The rows read so far, newest first; null until the first page arrives. */
    rows: readonly NotificationItem[] | null;
    /** The newest page could not be read: say so with a retry, never show it as an empty center. */
    failed: boolean;
    retry: () => void;
    retrying: boolean;
    /** Null when the last page has been read. */
    more: (() => void) | null;
    /** The next page is on its way, or did not arrive; `more` asks for it again. */
    moreBusy: boolean;
    moreFailed: boolean;
    /** Shows the named rows (all with `null`) as read at once and tells the server. */
    markRead: (ids: readonly number[] | null) => void;
  }>;

type Setters = Readonly<{
  next: number | null;
  setList: (change: (current: CenterList) => CenterList) => void;
}>;

/** The older pages. `generation` counts the reads of the newest one: an answer from before the last of them is dropped. */
function useOlder({ next, setList }: Setters, generation: Readonly<{ current: number }>) {
  const [failed, setFailed] = useState(false);
  const { busy, run } = useBusy();
  const older = async (before: number) => {
    const mine = generation.current;
    const page = await fetchCenterPage(api.session, before);
    if (mine !== generation.current) return;
    setFailed(page === null);
    if (page === null) return;
    setList((current) => ({
      rows: appendRows(current.rows ?? [], page.items),
      next: page.nextBefore,
    }));
    setUnread(page.unread);
  };
  const more = next === null ? null : () => void run(() => older(next));
  return { more, moreBusy: busy, moreFailed: failed };
}

/**
 * The notification center's rows (FR-1824): the newest page each time the screen gains focus, the app comes back or a
 * person pulls (older pages already loaded stay), older pages on request. Every answer refreshes the bell's count.
 */
export function useCenter(): Center {
  const [list, setList] = useState<CenterList>({ rows: null, next: null });
  const [failed, setFailed] = useState(false);
  const generation = useRef(0);
  const first = useCallback(async () => {
    const mine = ++generation.current;
    const page = await fetchCenterPage(api.session, null);
    if (mine !== generation.current) return;
    setFailed(page === null);
    if (page === null) return;
    setList((current) => mergeFirstPage(current, page));
    setUnread(page.unread);
  }, []);
  const again = useFresh(first);
  const retry = useBusy();
  const markRead = useCallback((ids: readonly number[] | null) => {
    setList((current) =>
      current.rows === null ? current : { ...current, rows: withRead(current.rows, ids) },
    );
    void markNotificationsRead(api.session, ids === null ? { all: true } : { ids: [...ids] }).then(
      setUnreadIfRead,
    );
  }, []);
  return {
    rows: list.rows,
    failed,
    retry: () => void retry.run(again),
    retrying: retry.busy,
    ...usePull(again),
    ...useOlder({ next: list.next, setList }, generation),
    markRead,
  };
}
