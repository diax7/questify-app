import { isRecord } from "#src/lib/is-record.ts";
import type { Page } from "#src/lib/use-pages.ts";

/** Somebody who asked to join, and the enrollment (`id`) the team decides on. */
export type JoinRequest = Readonly<{
  id: string;
  username: string;
  /** The character they wear. */
  avatar: string;
  /** The frame around it, null when none is worn; an API from before 0256 leaves it out. */
  frame?: string | null;
  /** Asked from the waiting list of a full event (FR-1821), not for approval of a private one. */
  waitlisted: boolean;
  requestedAt: string;
}>;

type Answer = Readonly<{
  requests: ReadonlyArray<
    Omit<JoinRequest, "id"> & Readonly<{ enrollmentId: string; status: "pending" | "declined" }>
  >;
  pending: number;
  nextCursor: string | null;
}>;

/**
 * The requests that wait, oldest first, and how many wait in the whole event; undefined for another shape. The API lists
 * the declined ones after them: from the first of those on nothing waits any more. The Players page still lists them.
 */
export function readRequests(
  body: unknown,
): Page<JoinRequest, Readonly<{ pending: number }>> | undefined {
  if (!isRecord(body) || !Array.isArray(body["requests"])) {
    return undefined;
  }
  const { requests, pending, nextCursor } = body as Answer;
  const waiting = requests.filter(({ status }) => status === "pending");
  return {
    rows: waiting.map(({ enrollmentId, username, avatar, frame, waitlisted, requestedAt }) => ({
      id: enrollmentId,
      username,
      avatar,
      frame: frame ?? null,
      waitlisted,
      requestedAt,
    })),
    next: waiting.length === requests.length ? nextCursor : null,
    extra: { pending },
  };
}
