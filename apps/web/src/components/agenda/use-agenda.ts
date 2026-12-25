"use client";

import type { TeamSession } from "@questify/shared";
import { useMemo } from "react";
import { allOf } from "#src/components/organizer/Awaited.tsx";
import { eventApi, useEventInfo } from "#src/components/organizer/EventScope.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import { readClock, type EventClock } from "#src/lib/agenda-day.ts";
import { placeOf, placesOf, type PlaceNames } from "#src/lib/agenda-lanes.ts";
import { namedPlaces, readMaps } from "#src/lib/maps.ts";
import { readTrail } from "#src/lib/quest-trail.ts";
import type { QuestView } from "#src/lib/quests.ts";
import { readSessions } from "#src/lib/sessions.ts";

/** People register all the time: the numbers are read again this often. */
const NUMBERS_EVERY_MS = 15_000;

const NO_SESSIONS: readonly TeamSession[] = [];
const NO_QUESTS: readonly QuestView[] = [];
const NO_PLACES: readonly PlaceNames[] = [];

/** Riyadh's clock, for the moment before the event's own is read. */
const UNREAD: EventClock = {
  zone: "Asia/Riyadh",
  dayStartHour: 0,
  startsAt: "1970-01-01T00:00:00.000Z",
  endsAt: "1970-01-01T00:00:00.000Z",
};

/** The event's agenda, its clock, the quests a session can lead to and the places it can be at. */
export function useAgenda(place: Place) {
  const api = eventApi(place);
  const read = useEventRead(`${api}/sessions`, readSessions, api, NUMBERS_EVERY_MS);
  const event = useEventRead(api, readClock, api);
  const trail = useEventRead(`${api}/quests`, readTrail, api);
  // The pins are only offered while a place is chosen: the page does not wait for them.
  const { state: maps } = useEventRead(`${api}/maps`, readMaps, api);
  const sessions = read.state.kind === "ready" ? read.state.value : NO_SESSIONS;
  const pinned = maps.kind === "ready" ? maps.value : undefined;
  const places = useMemo(
    () =>
      placesOf([
        ...(pinned === undefined ? NO_PLACES : namedPlaces(pinned)),
        ...sessions.map(placeOf),
      ]),
    [pinned, sessions],
  );
  return {
    api,
    needs: allOf(read, event, trail),
    sessions,
    clock: event.state.kind === "ready" ? event.state.value : UNREAD,
    quests:
      trail.state.kind === "ready"
        ? trail.state.value.categories.flatMap(({ quests }) => quests)
        : NO_QUESTS,
    /** Every place that has a name already: the pins of the event's maps, and where sessions are. */
    places,
    /** An archived event is only read. */
    changes: useEventInfo()?.facts?.statusNow !== "archived",
    refresh: read.refresh,
  };
}

export type Agenda = ReturnType<typeof useAgenda>;
