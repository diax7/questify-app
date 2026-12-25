"use client";

import type { Needed } from "#src/components/organizer/Awaited.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { readEvents, type EventView } from "#src/lib/events.ts";
import { readTeam, type Invite, type Member } from "#src/lib/team.ts";

/** The organizer's events, which somebody's access is made of. */
export type TeamEvents = Readonly<{ list: readonly EventView[]; read: Needed }>;

const NO_MEMBERS: readonly Member[] = [];
const NO_INVITES: readonly Invite[] = [];
const NO_EVENTS: readonly EventView[] = [];

/** While the page is open, somebody may accept their invite. */
const EVERY_MS = 15_000;

/** Who is on the team, who was asked to join it, and the events they can be given. */
export function useTeam(api: string) {
  const team = useEventRead(`${api}/members`, readTeam, api, EVERY_MS);
  const events = useEventRead(`${api}/events`, readEvents, api);
  const there = team.state.kind === "ready" ? team.state.value : undefined;
  return {
    read: team,
    members: there?.members ?? NO_MEMBERS,
    invites: there?.invites ?? NO_INVITES,
    events: {
      list: events.state.kind === "ready" ? events.state.value : NO_EVENTS,
      read: events,
    } satisfies TeamEvents,
  };
}
