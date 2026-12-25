"use client";

import type { Language, TeamMap, TeamMapPin } from "@questify/shared";
import { useState } from "react";
import { useProblems } from "#src/components/organizer/use-problems.ts";
import type { SendStep } from "#src/components/organizer/use-steps.ts";
import type { Spot } from "#src/lib/map-board.ts";
import {
  newPin,
  pinBody,
  pinProblems,
  pinTyped,
  refusedPin,
  type PinTyped,
} from "#src/lib/pin-form.ts";

/** The form of one pin as it is typed: what is wrong with it, and how it is sent. A new one stands `at` its place. */
export function usePinForm(language: Language, map: TeamMap, pin: TeamMapPin | null, at: Spot) {
  const [first] = useState(() => (pin === null ? newPin({ x: at.x, y: at.y }) : pinTyped(pin)));
  const [typed, setTyped] = useState(first);
  const problems = useProblems(language, typed, pinProblems(typed), refusedPin);
  /** Whether the server took it. */
  const send = async (step: SendStep): Promise<boolean> => {
    const payload = pinBody(typed);
    const path = `/maps/${map.id}/pins`;
    const answer = await step(
      pin === null
        ? { method: "POST", path, payload }
        : { method: "PUT", path: `${path}/${pin.id}`, payload },
    );
    return answer !== null;
  };
  return {
    ...problems,
    typed,
    dirty: JSON.stringify(typed) !== JSON.stringify(first),
    set: (patch: Partial<PinTyped>) => setTyped((before) => ({ ...before, ...patch })),
    send,
  };
}

export type PinForm = ReturnType<typeof usePinForm>;
