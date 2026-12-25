import type { MessageKey } from "@questify/shared";

/**
 * Sums on the wall clock a date-time field holds (`2026-12-25T16:00`). Zones do not matter to them: every time is read on
 * one clock.
 */

/** Its year begins with no zero: the first digit typed into a field's year makes the year 2, not a time that is meant. */
const LOCAL_TIME = /^[1-9]\d{3}-\d{2}-\d{2}T\d{2}:\d{2}$/;
export const isTime = (local: string): boolean =>
  LOCAL_TIME.test(local) && !Number.isNaN(Date.parse(`${local}Z`));

/** The same wall clock, that much later. */
export const later = (local: string, ms: number): string =>
  new Date(Date.parse(`${local}Z`) + ms).toISOString().slice(0, 16);

/** How much later the second is; 0 when one of them is not a time. */
export const between = (from: string, to: string): number =>
  isTime(from) && isTime(to) ? Date.parse(`${to}Z`) - Date.parse(`${from}Z`) : 0;

/** When an event runs, as its two fields hold it, and for how long: the end moves along when the start is moved. */
export type Times = Readonly<{ startsAt: string; endsAt: string; lengthMs: number }>;

/** The start moves and the end moves along, so a six-hour evening stays one. */
export const movedStart = (
  { endsAt, lengthMs }: Times,
  startsAt: string,
): Pick<Times, "startsAt" | "endsAt"> => ({
  startsAt,
  endsAt: isTime(startsAt) ? later(startsAt, lengthMs) : endsAt,
});

/** A new end sets how long it runs; one that is no end yet leaves that as it was. */
export function movedEnd(
  { startsAt, lengthMs }: Times,
  endsAt: string,
): Pick<Times, "endsAt" | "lengthMs"> {
  const length = between(startsAt, endsAt);
  return { endsAt, lengthMs: length > 0 ? length : lengthMs };
}

/** What is wrong with the two times: one that is missing, or an end that is not after its start. */
export const timeProblems = ({
  startsAt,
  endsAt,
}: Pick<Times, "startsAt" | "endsAt">): Readonly<
  Partial<Record<"startsAt" | "endsAt", MessageKey>>
> => ({
  ...(isTime(startsAt) ? {} : { startsAt: "events.invalid.startsAt" }),
  ...(isTime(endsAt) && (!isTime(startsAt) || between(startsAt, endsAt) > 0)
    ? {}
    : { endsAt: "events.invalid.endsAt" }),
});
