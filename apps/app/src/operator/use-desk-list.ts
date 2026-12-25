import { useRef } from "react";
import { api } from "#src/api/app-session.ts";
import {
  fetchDeskList,
  readyFirst,
  withSamePhotos,
  type DeskList,
} from "#src/operator/desk-list.ts";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { useHalfMinutes } from "#src/operator/use-station-today.ts";
import { useRead, type Read } from "#src/questify/use-read.ts";

const NOTHING: DeskList = { prizes: [], more: false };

/**
 * What waits at the desk (FR-925). It is read again on every return and every half minute, always as far as the person has
 * opened it, and what was read last stays readable without a connection. `allowed`: this operator hands over prizes.
 */
export function useDeskList(allowed: boolean): Read<DeskList> & Readonly<{ readMore: () => void }> {
  const { eventId, removed } = useOperator();
  const pages = useRef(1);
  const shown = useRef(NOTHING.prizes);
  const passed = useHalfMinutes();
  const read = useRead(async () => {
    if (!allowed) return NOTHING;
    const answer = await fetchDeskList(api.session, eventId, pages.current);
    if (answer.kind === "removed") removed();
    if (answer.kind !== "list") return null;
    shown.current = withSamePhotos(readyFirst(answer.list.prizes), shown.current, Date.now());
    return { ...answer.list, prizes: shown.current };
  }, [eventId, allowed, passed]);
  const readMore = () => {
    pages.current += 1;
    read.retry();
  };
  return { ...read, readMore };
}
