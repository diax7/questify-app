import { memberAnnouncementSchema, type MemberAnnouncement } from "@questify/shared";
import type { Session } from "#src/api/session.ts";

export function memberAnnouncementsOf(body: unknown): MemberAnnouncement[] | undefined {
  const list =
    typeof body === "object" && body !== null
      ? (body as { announcements?: unknown }).announcements
      : undefined;
  const result = memberAnnouncementSchema.array().safeParse(list);
  return result.success ? result.data : undefined;
}

/** What the organizer announced last (FR-807), the newest first; null when it could not be read. */
export async function fetchAnnouncements(
  session: Pick<Session, "request">,
  eventId: string,
  size: number,
): Promise<readonly MemberAnnouncement[] | null> {
  const answer = await session.request({
    method: "GET",
    path: `/v1/events/${encodeURIComponent(eventId)}/announcements?size=${size}`,
  });
  return answer.kind === "ok" ? (memberAnnouncementsOf(answer.body) ?? null) : null;
}
