import type { OwnDaily } from "@questify/shared";
import { useEffect, useState } from "react";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { useSignal } from "#src/api/signal.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { fetchOwnDaily } from "#src/daily/daily-api.ts";
import { useClock } from "#src/event/use-clock.ts";
import { fetchPublicPage, type ListedEvent } from "#src/explore/public-events.ts";
import type { HomeEvent, MyEventsRead } from "#src/home/home-reads.ts";
import { keptMyEvents, loadInvitations, loadMyEvents } from "#src/home/home-reads.ts";
import { nowOf, type Now } from "#src/home/now.ts";
import { useAppWide } from "#src/home/use-app-wide.ts";
import type { Invitation } from "#src/join/join-api.ts";
import { keptOperatorEvents, loadOperatorEvents } from "#src/operator/kept-events.ts";
import type { OperatorEvent } from "#src/operator/operator-api.ts";
import { capabilities } from "#src/platform/current.ts";
import { useQuestifySync } from "#src/questify/QuestifySyncProvider.tsx";
import { partOf, together, type Part, type Together } from "#src/questify/together.ts";
import { useRead } from "#src/questify/use-read.ts";

/** What the phone itself kept, for as long as the server has not answered; undefined until it has been looked for. */
function useKept<T>(wanted: boolean, find: () => Promise<T | null>): T | null | undefined {
  const [kept, setKept] = useState<T | null>();
  useEffect(() => {
    if (!wanted) return;
    let current = true;
    void find().then(
      (found) => current && setKept(found),
      () => current && setKept(null),
    );
    return () => {
      current = false;
    };
    // Looked for once: from then on the server's answers take its place.
  }, [wanted]);
  return wanted ? kept : null;
}

const NO_GAMES: OwnDaily = { challenge: null, word: null };
const NO_EVENTS: MyEventsRead = { events: [], recent: {}, clockOffsetMs: 0 };
const keptEvents = () => keptMyEvents(keyValueStore);
const keptOperators = () => keptOperatorEvents(keyValueStore);

const NOT_ASKED: readonly ListedEvent[] = [];

async function publicEvents(): Promise<readonly ListedEvent[] | null> {
  const page = await fetchPublicPage(api.client, null);
  return page.kind === "page" ? page.events : null;
}

/** The first of the events that are open to everybody, without the player's own, for as long as they have a place here. */
function useTonight(wanted: boolean, own: readonly HomeEvent[]): Part<readonly ListedEvent[]> {
  const read = useRead(async () => (wanted ? publicEvents() : NOT_ASKED), [wanted]);
  if (!wanted) return { read, value: NOT_ASKED };
  // What stood there before they were wanted is no answer.
  const listed = read.data === NOT_ASKED ? null : read.data;
  const others = listed?.filter(({ id }) => own.every((event) => event.id !== id));
  return { read, value: others ?? null };
}

/** What only somebody who is signed in has. `games` is whether the layout shows one of the daily games. */
function useOwn(signedIn: boolean, games: boolean) {
  const { version } = useQuestifySync();
  const staff = signedIn && capabilities.operatorTools;
  const events = useRead(
    async () => (signedIn ? loadMyEvents(api.session, keyValueStore) : null),
    [signedIn],
  );
  const invitations = useRead(
    async () => (signedIn ? loadInvitations(api.session) : []),
    [signedIn],
  );
  const operator = useRead(
    async () => (staff ? loadOperatorEvents(api.session, keyValueStore) : []),
    [staff],
  );
  const daily = useRead(
    async () => (signedIn && games ? fetchOwnDaily(api.session) : NO_GAMES),
    [version, signedIn, games],
  );
  return {
    events: partOf(events, useKept(signedIn, keptEvents)),
    invitations: partOf(invitations, null),
    operator: partOf(operator, useKept(staff, keptOperators)),
    daily: partOf(daily, null),
  };
}

/** Which event the page is about, and which others the player has. */
function useGate({ read, value }: Part<MyEventsRead>, signedOut: boolean) {
  const { events, recent, clockOffsetMs } = value ?? NO_EVENTS;
  const clock = useClock() + clockOffsetMs;
  const now = nowOf(events, recent, clock);
  return {
    events,
    now,
    clock,
    known: signedOut || value != null,
    others: read.data === null ? [] : events.filter(({ id }) => id !== now?.event.id),
  };
}

export type HomeData = Together &
  Readonly<{
    /** Whether it is known what the page is about: which events the player has, or that nobody is signed in. */
    known: boolean;
    /** What it is about: the one event that stands at the gate. */
    now: Now<HomeEvent> | null;
    /** The server's time, as near as its last list of events tells. */
    clock: number;
    /** The player's other events, once the server has given the list: before that only the one at the gate stands on it. */
    others: readonly HomeEvent[];
    /** Where to go tonight, for somebody without an event that is on or to come; null while the list is on its way. */
    tonight: readonly ListedEvent[] | null;
    invitations: readonly Invitation[];
    operator: readonly OperatorEvent[];
    /** Null while it is not known yet. */
    daily: OwnDaily | null;
  }>;

/**
 * Everything Home shows, read again whenever it is looked at, on a pull and on return. Each part keeps its last good
 * answer, so a read that fails takes nothing away, and all of them together have one failure and one retry.
 */
export function useHome(games: boolean): HomeData {
  const { status } = usePlayer().state;
  const lost = useSignal() === "lost";
  const signedIn = status === "signed_in";
  const appWide = useAppWide();
  const own = useOwn(signedIn, games);
  const { events, ...gate } = useGate(own.events, status === "signed_out");
  const free = gate.now === null || gate.now.state === "over";
  const tonight = useTonight(gate.known && free, events);
  return {
    // Nothing of an account is missing for somebody who is not signed in.
    ...together([appWide, tonight, ...(signedIn ? Object.values(own) : [])], lost),
    ...gate,
    tonight: tonight.value ?? null,
    invitations: own.invitations.value ?? [],
    operator: own.operator.value ?? [],
    daily: own.daily.read.data,
  };
}
