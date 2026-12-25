import { useEvent } from "#src/event/EventContext.tsx";

/** The time zone of the event a page belongs to, or Questify's own until the player's events have been read. */
export function useZone(): string {
  const { eventId, events } = useEvent();
  return events?.find(({ id }) => id === eventId)?.timezone ?? "Asia/Riyadh";
}
