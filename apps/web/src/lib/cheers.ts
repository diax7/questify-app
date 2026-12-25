import {
  CHEER_MOMENT_DEFAULT_MINUTES,
  CHEER_MOMENT_MINUTES,
  type CheerMomentMinutes,
} from "@questify/shared";
import { isRecord } from "#src/lib/is-record.ts";

/** The Cheers section of the Big screen page as `GET …/cheers` answers it (T-509). */
export type CheersReading = Readonly<{
  /** Whether the big-screen add-on is active; a moment cannot start without it. */
  enabled: boolean;
  /** The event's own Cheers switch. */
  switchOn: boolean;
  /** Whether the platform allows Cheers at all. */
  platformOn: boolean;
  /** The live moment's end (ISO), or null. */
  endsAt: string | null;
}>;

/** The reading in an answer, or undefined when it is not one. */
export function cheersReadingOf(body: unknown): CheersReading | undefined {
  if (!isRecord(body) || typeof body["enabled"] !== "boolean") {
    return undefined;
  }
  const live = isRecord(body["live"]) ? body["live"] : null;
  return {
    enabled: body["enabled"],
    switchOn: body["switch"] !== false,
    platformOn: body["platformOn"] !== false,
    endsAt: live !== null && typeof live["endsAt"] === "string" ? live["endsAt"] : null,
  };
}

/** Until when a moment runs; null while none does, and once its end has passed on this device's clock. */
export const runsUntil = ({ endsAt }: CheersReading, now: number | null): string | null =>
  endsAt === null || (now !== null && Date.parse(endsAt) <= now) ? null : endsAt;

/** Whether a moment can start at all: the add-on and both switches are on. */
export const cheersReady = ({ enabled, switchOn, platformOn }: CheersReading): boolean =>
  enabled && switchOn && platformOn;

/** The lengths offered for a moment, and the one chosen first. */
export const MOMENT_CHOICES: readonly CheerMomentMinutes[] = CHEER_MOMENT_MINUTES;
export const DEFAULT_MOMENT_MINUTES = CHEER_MOMENT_DEFAULT_MINUTES;
