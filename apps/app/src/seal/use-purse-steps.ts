import { purseSteps, type Award, type PurseSteps } from "#src/event/award.ts";
import { useBalance } from "#src/event/purse.ts";

/**
 * The steps of the purse for what was won. A quest that somebody else finished, such as the event's team with a scan, names
 * no balance: the phone reads it from the server then (`event/purse-read.ts`), and the purse goes there once it has come.
 */
export function usePurseSteps(eventId: string, award: Award | null): PurseSteps | null {
  const now = useBalance(eventId);
  return award === null ? null : purseSteps(award, now);
}
