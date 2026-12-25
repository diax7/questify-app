import { useEffect, useState } from "react";
import { api, keyValueStore } from "#src/api/app-session.ts";
import type { Pull } from "#src/api/use-fresh.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import {
  fetchMyTickets,
  markSeen,
  sendingOffBy,
  type MyTicket,
  type SendingOff,
} from "#src/event/help.ts";
import { fetchHome, type Home, type HomeAnswer } from "#src/event/home-api.ts";
import { keptHome } from "#src/event/kept-homes.ts";
import { useAnsweredFirst } from "#src/help/use-answered-first.ts";
import { useRead, type Read } from "#src/questify/use-read.ts";

type Standing = Extract<HomeAnswer, { kind: "home" | "gone" }>;

/** The player's requests in an event. Showing them is seeing the answers on them, so the server is told. */
async function readTickets(eventId: string): Promise<readonly MyTicket[] | null> {
  const tickets = await fetchMyTickets(api.session, eventId);
  if (tickets === undefined) return null;
  // One that does not get through is told the next time.
  void markSeen(api.session, eventId, tickets).catch(() => undefined);
  return tickets;
}

async function readStanding(eventId: string): Promise<Standing | null> {
  const answer = await fetchHome(api.session, eventId);
  return answer.kind === "home" || answer.kind === "gone" ? answer : null;
}

/** The event's Home as this phone saw it last, so a page about it stands there at once. */
export function useKeptHome(eventId: string): Home | null {
  const [kept, setKept] = useState<Home | null>(null);
  useEffect(() => {
    let here = true;
    void keptHome(keyValueStore, eventId).then((home) => {
      if (here && home !== undefined) setKept(home);
    });
    return () => {
      here = false;
    };
  }, [eventId]);
  return kept;
}

/**
 * What stands against sending, by what the server says now or this phone saw last; undefined while neither has said. One
 * that cannot be read stands against nothing: the server decides again on every send.
 */
function offBy(
  { data, failed }: Pick<Read<Standing>, "data" | "failed">,
  kept: Home | null,
  helpOn: boolean,
): SendingOff | null | undefined {
  if (data?.kind === "gone") return "not_member";
  const home = data?.home ?? kept;
  return home === null && !failed ? undefined : sendingOffBy(home, helpOn, Date.now());
}

/** Whether something may be sent to the event's team, and whether a photo can go with it. */
function useSending(eventId: string, helpOn: boolean) {
  const read = useRead(() => readStanding(eventId), [eventId]);
  const kept = useKeptHome(eventId);
  /** What the server said to something that was sent. */
  const [refused, refuse] = useState<SendingOff | null>(null);
  const home = read.data?.kind === "home" ? read.data.home : kept;
  const pull = () => {
    refuse(null);
    read.pull();
  };
  return { home, off: refused ?? offBy(read, kept, helpOn), refuse, pull };
}

/**
 * Whether the requests stand before the ways to ask: when an answer waits there that nobody has read. Decided once, when
 * they come: read on this visit, an answer stays where it is. Until then Home knows whether one waits.
 */
function useAnswered(tickets: readonly MyTicket[] | null, home: Home | null): boolean {
  const [before, setBefore] = useState<boolean | null>(null);
  const waits =
    tickets === null ? (home?.helpUnread ?? 0) > 0 : tickets.some(({ unread }) => unread);
  const come = tickets !== null;
  useEffect(() => {
    if (come) setBefore((known) => known ?? waits);
  }, [come, waits]);
  return before ?? waits;
}

/**
 * What Get help inside an event stands on (T-310, T-312): the player's requests there, a new answer first, and what may be
 * sent now.
 */
export function useHelp() {
  const { eventId, helpOn } = useEvent();
  const mine = useRead(() => readTickets(eventId), [eventId]);
  const { home, off, refuse, pull: sending } = useSending(eventId, helpOn);
  const answered = useAnswered(mine.data, home);
  const data = useAnsweredFirst(mine.data);
  /** A pull asks again for both, so a page that took nothing takes something again when the event does. */
  const pull = () => {
    sending();
    mine.pull();
  };
  const pulled: Pull = { pulling: mine.pulling, pull };
  return {
    eventId,
    mine: { ...mine, data },
    home,
    pulled,
    answered,
    photos: home?.photos ?? false,
    off,
    refuse,
  };
}
