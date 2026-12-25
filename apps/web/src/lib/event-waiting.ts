import type { EventStatus } from "#src/lib/events.ts";
import { isRecord } from "#src/lib/is-record.ts";
import type { Waits } from "#src/lib/menu-rows.ts";

/**
 * What the badges of an event's menu count. A badge means one thing: someone on the team must act (4.5). So requests that
 * Questify holds are not counted, and an owner's decision is only counted for the owner.
 */

/** The reads behind the badges, under the event's own address. */
export type WaitingRead = "inbox" | "control" | "readiness" | "results";

/** The reads that can hold something to do at this point of the event. An archived event asks nothing of anyone. */
export function waitingReads(status: EventStatus, owner: boolean): readonly WaitingRead[] {
  const later: Readonly<Record<EventStatus, readonly WaitingRead[]>> = {
    draft: ["inbox", "readiness"],
    scheduled: ["inbox", "readiness"],
    live: ["inbox", "control"],
    ended: owner ? ["inbox", "results"] : ["inbox"],
    archived: [],
  };
  return later[status];
}

const countOf = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;

const partOf = (body: unknown, part: string): Record<string, unknown> => {
  const value = isRecord(body) ? body[part] : undefined;
  return isRecord(value) ? value : {};
};

/**
 * What one answer says, by page. It takes the numbers it knows and leaves the rest, so an answer that gains a field, or
 * loses one, never empties the menu.
 */
export function waitsIn(read: WaitingRead, body: unknown): Waits {
  if (!isRecord(body)) {
    return {};
  }
  switch (read) {
    case "inbox":
      return {
        help: Object.values(partOf(body, "tickets")).reduce<number>(
          (sum, value) => sum + countOf(value),
          0,
        ),
        submissions: countOf(body["submissions"]),
        flags: countOf(body["flags"]),
        players: countOf(partOf(body, "joinRequests")["pending"]),
      };
    case "control":
      return { rewards: countOf(partOf(body, "counts")["lowStock"]) };
    case "readiness":
      return { "": countOf(partOf(body, "counts")["blocking"]) };
    case "results":
      return { prizes: body["state"] === "open" ? 1 : 0 };
  }
}
