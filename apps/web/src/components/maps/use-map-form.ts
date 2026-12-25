"use client";

import type { Language, TeamMap } from "@questify/shared";
import { useState } from "react";
import { useProblems } from "#src/components/organizer/use-problems.ts";
import type { SendStep } from "#src/components/organizer/use-steps.ts";
import {
  NEW_MAP,
  mapBody,
  mapInAnswer,
  mapProblems,
  mapTyped,
  refusedMap,
  type MapTyped,
} from "#src/lib/map-form.ts";

/** The form of one map as it is typed: what is wrong with it, and how it is sent. */
export function useMapForm(language: Language, map: TeamMap | null) {
  const [first] = useState(() => (map === null ? NEW_MAP : mapTyped(map)));
  const [typed, setTyped] = useState(first);
  /** The map as the server gave it back, so the page can show it. */
  const [made, setMade] = useState(map?.id ?? null);
  const problems = useProblems(language, typed, mapProblems(typed), refusedMap);
  /** Whether the server took it. */
  const send = async (step: SendStep): Promise<boolean> => {
    const payload = mapBody(typed);
    const answer = await step(
      map === null
        ? { method: "POST", path: "/maps", payload }
        : { method: "PUT", path: `/maps/${map.id}`, payload },
    );
    setMade((before) => mapInAnswer(answer?.body)?.id ?? before);
    return answer !== null;
  };
  return {
    ...problems,
    typed,
    /** The map's id once the server has it. */
    id: made,
    dirty: JSON.stringify(typed) !== JSON.stringify(first),
    set: (patch: Partial<MapTyped>) => setTyped((before) => ({ ...before, ...patch })),
    send,
  };
}
