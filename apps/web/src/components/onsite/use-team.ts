"use client";

import { OPERATOR_RECENT_FIRST, type Language } from "@questify/shared";
import { useState } from "react";
import type { Needed } from "#src/components/organizer/Awaited.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { readActivity } from "#src/lib/operator-activity.ts";
import { readTeam, stationsOf, teamRows, type Team } from "#src/lib/operators.ts";
import { readQuestList } from "#src/lib/room.ts";
import type { ConsoleRead } from "#src/lib/use-console-read.ts";

/** A code turns into an operator, and an operator scans, while somebody looks at the page. */
const EVERY_MS = 30_000;

const NOBODY: Team = { operators: [], invites: [] };

const valueOf = <T>(state: ConsoleRead<T>): T | null =>
  state.kind === "ready" ? state.value : null;

/** The page waits for the people and their day together, so nothing jumps; it stands without the day when only that failed. */
const together = (people: Needed, day: Needed): Needed =>
  people.state.kind === "ready" && day.state.kind === "loading"
    ? { state: day.state, reload: people.reload }
    : people;

/** The event's operators with their codes and invites, what they did today, and the quests they can be limited to. */
export function useTeam(language: Language, api: string) {
  const [limit, setLimit] = useState(OPERATOR_RECENT_FIRST);
  const people = useEventRead(`${api}/operators?lang=${language}`, readTeam, api, EVERY_MS);
  const day = useEventRead(
    `${api}/operators/activity?recent=${limit}`,
    readActivity,
    api,
    EVERY_MS,
  );
  const quests = valueOf(useEventRead(`${api}/quests`, readQuestList, api).state);
  const team = valueOf(people.state) ?? NOBODY;
  const today = valueOf(day.state);
  const read = together(people, day);
  return {
    read,
    day,
    today,
    invites: team.invites,
    /** Null until they were read. */
    rows: read.state.kind === "ready" ? teamRows(team, today?.operators ?? []) : null,
    /** Null until they were read: then nobody knows yet what a limit names. */
    stations: quests === null ? null : stationsOf(quests.categories, language),
    /** Reads the people again, without a word when that fails. */
    look: people.refresh,
    limit,
    more: setLimit,
  };
}

export type TeamReads = ReturnType<typeof useTeam>;
