import { useState } from "react";
import { purseSteps, type Award, type PurseSteps } from "#src/event/award.ts";
import { useBalance } from "#src/event/purse.ts";
import type { Purse } from "#src/seal/use-payment.ts";

/**
 * The steps of the purse for what was won. A quest that somebody else finished, such as the event's team with a scan, names
 * no balance: the phone reads it from the server then (`event/purse-read.ts`), and the purse goes there once it has come.
 */
export function usePurseSteps(eventId: string, award: Award | null): PurseSteps | null {
  const now = useBalance(eventId);
  return award === null ? null : purseSteps(award, now);
}

/**
 * The purse of the first beat: the bonus of a finished stage comes with the second. While a code or a result is checked it
 * keeps the number it began with, because the answer is noted a moment before the seal tells of it.
 */
export function useFirstPurse(eventId: string, award: Award | null): Purse | null {
  const now = useBalance(eventId);
  const steps = usePurseSteps(eventId, award);
  const [held, hold] = useState(now);
  if (held === null && now !== null) hold(now);
  if (award === null) return held === null ? null : { before: held, after: held };
  return steps === null ? null : { before: steps.before, after: steps.sealed };
}
