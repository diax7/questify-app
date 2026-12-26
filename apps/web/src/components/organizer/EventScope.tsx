"use client";

import type { EventTerms, Language } from "@questify/shared";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { ImageScope } from "#src/components/ImageField.tsx";
import { TermsScope } from "#src/components/TermsScope.tsx";
import { startBeat } from "#src/lib/beat.ts";
import { eventPlaceIn, type EventPageGates } from "#src/lib/dashboard-nav.ts";
import { changesFrame, movesOnAt, type EventFacts, type EventFrame } from "#src/lib/event-frame.ts";
import { waitingReads, waitsIn } from "#src/lib/event-waiting.ts";
import type { EventStatus } from "#src/lib/events.ts";
import { pathAfterLanguage } from "#src/lib/language.ts";
import type { Waits } from "#src/lib/menu-rows.ts";
import { FROM_A_TIMER, afterChanges, onChanged, requestJson } from "#src/lib/post-json.ts";
import { useKeptFocus } from "#src/lib/use-kept-focus.ts";
import { useReadAgain, useRefresh } from "#src/lib/use-refresh.ts";

/** What stands around every page of one event: who is looking, at which event, and where that event stands. */
export type EventInfo = Readonly<{
  language: Language;
  organizerId: string;
  eventId: string;
  owner: boolean;
  /** An editor who is limited to some events cannot create one. */
  canCreate: boolean;
  /** Questify has suspended the event, or its organizer (ADR-406): the shell says why, and nothing can be changed. */
  suspended: boolean;
  /** The event's name, state and times; null when it could not be read. */
  facts: EventFacts | null;
  /** Where it stands with Questify; null when that could not be read. */
  activation: EventFrame["activation"];
  gates: EventPageGates;
  /** The event's own words (FR-942). */
  terms: EventTerms;
  /** Whether this server stores images, so the event's pages show their image fields (ADR-829). */
  photos: boolean;
}>;

const InfoContext = createContext<EventInfo | null>(null);
const WaitsContext = createContext<Waits>({});

/** The surrounding event, or null outside an event's pages. */
export const useEventInfo = (): EventInfo | null => useContext(InfoContext);

/** Whether this person gets to see the event's printed codes: not a Questify admin who only looks (`visitGates`). */
export const useSeesCodes = (): boolean => useEventInfo()?.gates.codes !== false;

/** What waits for this person in the surrounding event, by page (`waitingOn` adds a link's pages up). */
export const useWaits = (): Waits => useContext(WaitsContext);

/** The open page of the surrounding event: "" for its overview. */
export const useEventPage = (): string =>
  eventPlaceIn(pathAfterLanguage(usePathname()))?.slug ?? "";

/** The event's own address in the API. */
export const eventApi = ({ organizerId, eventId }: Pick<EventInfo, "organizerId" | "eventId">) =>
  `/v1/organizers/${organizerId}/events/${eventId}`;

/** The address of the event's overview; its other pages follow it. */
export const eventPages = ({
  language,
  organizerId,
  eventId,
}: Pick<EventInfo, "language" | "organizerId" | "eventId">) =>
  `/${language}/organizers/${organizerId}/events/${eventId}`;

/**
 * Keeps what the menu, the tabs and the page titles say about one event right, while its pages change inside it, and the
 * keyboard's place on whichever of them is open: none of them has to call `useKeptFocus` itself. Its pages speak in the
 * event's own words and know its pictures from here.
 */
export function EventScope({
  info: read,
  children,
}: Readonly<{ info: EventInfo; children: ReactNode }>) {
  const info = useLastWhole(read);
  const { organizerId, eventId, facts, terms, photos } = info;
  const api = eventApi(info);
  useKeptFocus();
  useFreshFrame(api, facts, read.facts === null);
  const waits = useCounts(api, facts?.statusNow ?? null, info.owner);
  return (
    <InfoContext.Provider value={info}>
      <WaitsContext.Provider value={waits}>
        <TermsScope terms={terms}>
          <ImageScope organizerId={organizerId} eventId={eventId} photos={photos}>
            {children}
          </ImageScope>
        </TermsScope>
      </WaitsContext.Provider>
    </InfoContext.Provider>
  );
}

/**
 * The event as it was last read whole. One answer that does not come, after a save or when the clock moves the event on,
 * takes nothing off an open page: not its name, not its words, and not what somebody is typing on it.
 */
function useLastWhole(read: EventInfo): EventInfo {
  const [whole, setWhole] = useState(read);
  useEffect(() => {
    if (read.facts !== null) {
      setWhole(read);
    }
  }, [read]);
  return read.facts === null && whole.eventId === read.eventId ? whole : read;
}

/** How often the clock is compared with the event's start and end. */
const CLOCK_MS = 30_000;

/**
 * Asks the server for the frame again when a page has changed what it shows, when the event has started or ended by the
 * clock, and when it could not be read (`unread`): a slow moment never leaves the menu without the event's name until a
 * reload. The server says what the state is; this only knows when to ask.
 */
function useFreshFrame(api: string, facts: EventFacts | null, unread: boolean): void {
  const { refresh } = useRefresh();
  useReadAgain(unread, true);
  useEffect(
    () =>
      onChanged((change) => {
        if (changesFrame(api, change)) {
          refresh();
        }
      }),
    [api, refresh],
  );
  useEffect(() => {
    const at = facts === null ? null : movesOnAt(facts);
    return at === null
      ? undefined
      : startBeat(() => {
          if (Date.now() >= at) {
            refresh();
          }
        }, CLOCK_MS);
  }, [facts, refresh]);
}

/** At most once a minute (4.5), beside the read after each answer. */
const COUNT_MS = 60_000;
const NOTHING: Waits = {};

/**
 * The numbers behind the badges: read when the event is opened, once a minute while it is looked at, when its tab is
 * shown again, and right after the event or anything in it was changed. A read that fails, or is asked to slow down,
 * keeps the last number. None of these reads is the person's own doing, so none of them keeps the session alive (CP12).
 */
function useCounts(api: string, status: EventStatus | null, owner: boolean): Waits {
  const [counted, setCounted] = useState<Readonly<{ of: string; waits: Waits }>>({
    of: "",
    waits: NOTHING,
  });
  // The numbers of a draft say nothing about the live event it becomes.
  const of = `${api} ${status}`;
  useEffect(() => {
    const reads = status === null ? [] : waitingReads(status, owner);
    if (reads.length === 0) {
      return undefined;
    }
    let round = 0;
    const read = () => {
      round += 1;
      const mine = round;
      for (const part of reads) {
        void requestJson("GET", `${api}/${part}`, undefined, FROM_A_TIMER).then((result) => {
          // An answer that a later question has overtaken would put an old number back.
          if (mine === round && result.ok) {
            setCounted((known) => ({
              of,
              waits: {
                ...(known.of === of ? known.waits : NOTHING),
                ...waitsIn(part, result.body),
              },
            }));
          }
        });
      }
    };
    const stopHearing = afterChanges(api, read);
    read();
    const stopBeat = startBeat(read, COUNT_MS);
    return () => {
      round = -1;
      stopHearing();
      stopBeat();
    };
  }, [api, status, owner, of]);
  return counted.of === of ? counted.waits : NOTHING;
}
