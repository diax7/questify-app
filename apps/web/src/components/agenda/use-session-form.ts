"use client";

import type { Language, TeamSession } from "@questify/shared";
import { useState } from "react";
import { useProblems } from "#src/components/organizer/use-problems.ts";
import type { SendStep } from "#src/components/organizer/use-steps.ts";
import type { EventClock } from "#src/lib/agenda-day.ts";
import {
  refusedSession,
  sessionBody,
  sessionProblems,
  type SessionTyped,
} from "#src/lib/session-form.ts";

/** The form of one session as it is typed: what is wrong with it, and how it is sent. */
export function useSessionForm(
  language: Language,
  session: TeamSession | null,
  start: SessionTyped,
  clock: EventClock,
) {
  const [first] = useState(start);
  const [typed, setTyped] = useState(first);
  const problems = useProblems(language, typed, sessionProblems(typed, clock), refusedSession);
  /** Whether the server took it. */
  const send = async (step: SendStep): Promise<boolean> => {
    const payload = sessionBody(typed, clock.zone);
    const answer = await step(
      session === null
        ? { method: "POST", path: "/sessions", payload }
        : { method: "PUT", path: `/sessions/${session.id}`, payload },
    );
    return answer !== null;
  };
  return {
    ...problems,
    typed,
    dirty: JSON.stringify(typed) !== JSON.stringify(first),
    set: (patch: Partial<SessionTyped>) => setTyped((before) => ({ ...before, ...patch })),
    send,
  };
}

export type SessionForm = ReturnType<typeof useSessionForm>;
