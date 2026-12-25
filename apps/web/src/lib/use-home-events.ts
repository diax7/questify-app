"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { startBeat } from "#src/lib/beat.ts";
import { readEvents } from "#src/lib/events.ts";
import type { OwnedEvent } from "#src/lib/home-cards.ts";
import { FROM_A_TIMER, requestJson } from "#src/lib/post-json.ts";
import type { Membership } from "#src/lib/staff-api.ts";

export type HomeEvents =
  | Readonly<{ kind: "loading" }>
  | Readonly<{ kind: "failed" }>
  | Readonly<{
      kind: "ready";
      events: readonly OwnedEvent[];
      /** The organizers whose events could not be read. */
      missing: readonly string[];
    }>;

/** An event that started or ended meanwhile moves to its card without a reload. */
const AGAIN_MS = 5 * 60_000;
/** Someone who works for many organizers does not ask for all of them in the same moment. */
const AT_ONCE = 4;

type Answer = Readonly<{ name: string; events: readonly OwnedEvent[] | undefined }>;

async function eventsOf(
  { organizerId, organizerName, role }: Membership,
  headers: Readonly<Record<string, string>>,
): Promise<Answer> {
  const path = `/v1/organizers/${organizerId}/events`;
  const result = await requestJson("GET", path, undefined, headers);
  const events = result.ok ? readEvents(result.body) : undefined;
  return {
    name: organizerName,
    events: events?.map((event) => ({
      event,
      organizerId,
      organizerName,
      owner: role === "owner",
    })),
  };
}

async function readAll(
  memberships: readonly Membership[],
  headers: Readonly<Record<string, string>>,
): Promise<HomeEvents> {
  const answers: Answer[] = [];
  for (let from = 0; from < memberships.length; from += AT_ONCE) {
    const next = memberships.slice(from, from + AT_ONCE);
    // oxlint-disable-next-line no-await-in-loop -- a few at a time, on purpose
    answers.push(...(await Promise.all(next.map((one) => eventsOf(one, headers)))));
  }
  const missing = answers.filter(({ events }) => events === undefined).map(({ name }) => name);
  return answers.length > 0 && missing.length === answers.length
    ? { kind: "failed" }
    : { kind: "ready", events: answers.flatMap(({ events }) => events ?? []), missing };
}

/** The events of every organizer this person works for. What was read stays while the next answer is on its way. */
export function useHomeEvents(
  memberships: readonly Membership[],
): Readonly<{ state: HomeEvents; reload: () => void }> {
  const [state, setState] = useState<HomeEvents>({ kind: "loading" });
  const round = useRef(0);
  const read = useCallback(
    async (quiet: boolean) => {
      round.current += 1;
      const mine = round.current;
      const next = await readAll(memberships, quiet ? FROM_A_TIMER : {});
      if (mine === round.current) {
        setState((before) =>
          quiet && next.kind === "failed" && before.kind === "ready" ? before : next,
        );
      }
    },
    [memberships],
  );
  useEffect(() => {
    void read(false);
    const stop = startBeat(() => void read(true), AGAIN_MS);
    return () => {
      round.current += 1;
      stop();
    };
  }, [read]);
  return { state, reload: () => void read(false) };
}
