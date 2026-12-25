import { useRef } from "react";
import { api } from "#src/api/app-session.ts";
import { fetchInbox, type InboxItem } from "#src/operator/inbox.ts";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { useRead, type Read } from "#src/questify/use-read.ts";

export type InboxList = Readonly<{
  /** This operator answers neither submissions nor requests. */
  off: boolean;
  items: readonly InboxItem[];
  more: boolean;
}>;

const OFF: InboxList = { off: true, items: [], more: false };

/**
 * What waits for this operator, oldest first. It is read again on every return and whenever the count on the tab
 * changes, always as far as the person has opened it, so the list never shrinks under their thumb.
 */
export function useInbox(): Read<InboxList> & Readonly<{ readMore: () => void }> {
  const { eventId, removed, waiting } = useOperator();
  const pages = useRef(1);
  const count = waiting?.kind === "count" ? waiting.total : null;
  const read = useRead(async () => {
    const items: InboxItem[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < pages.current; page += 1) {
      const answer = await fetchInbox(api.session, eventId, cursor);
      if (answer.kind === "removed") removed();
      if (answer.kind === "off") return OFF;
      if (answer.kind !== "inbox") return null;
      items.push(...answer.inbox.items);
      cursor = answer.inbox.nextCursor;
      if (cursor === null) break;
    }
    return { off: false, items, more: cursor !== null };
  }, [eventId, count]);
  const readMore = () => {
    pages.current += 1;
    read.retry();
  };
  return { ...read, readMore };
}
