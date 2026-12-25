import { isRecord } from "#src/lib/is-record.ts";
import { requestJson } from "#src/lib/post-json.ts";

/** How many prizes players still hold in the event, or null when the count could not be read (T-602d). */
export async function countHeldPrizes(
  organizerId: string,
  eventId: string,
): Promise<number | null> {
  const { ok, body } = await requestJson(
    "GET",
    `/v1/organizers/${organizerId}/events/${eventId}/held-prizes`,
  );
  const held = isRecord(body) ? body["held"] : undefined;
  return ok && typeof held === "number" ? held : null;
}
