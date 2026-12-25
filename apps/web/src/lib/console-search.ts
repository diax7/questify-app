import { toWesternDigits, type PlayerSearchBy } from "@questify/shared";
import { isEventId } from "#src/lib/console.ts";
import { organizersPath, readOrganizerPage } from "#src/lib/console-organizers.ts";
import { isRecord } from "#src/lib/is-record.ts";
import { requestJson } from "#src/lib/post-json.ts";
import type { StepAnswer } from "#src/ui/MenuResults.tsx";

/** A search for a player, as the Players page sends it. */
export type PlayerQuestion = Readonly<{ by: PlayerSearchBy; q: string }>;

const USERNAME = /^@[^\s@]+$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SAUDI_MOBILE = /^(?:\+|00)?(?:966)?0?5\d{8}$/;
const JOIN_CODE = /^[A-Za-z0-9]{4,12}$/;

/**
 * The player a text in the console's search is about: `@` starts a username, and an email or a Saudi mobile can only be
 * a person's. Null for everything else, which is a page, an organizer or an event.
 */
export function playerIn(typed: string): PlayerQuestion | null {
  const text = typed.trim();
  if (USERNAME.test(text)) {
    return { by: "username", q: text.slice(1) };
  }
  if (EMAIL.test(text)) {
    return { by: "email", q: text };
  }
  const number = toWesternDigits(text).replace(/[\s()-]/g, "");
  return SAUDI_MOBILE.test(number) ? { by: "phone", q: number } : null;
}

/** The join code a text can be, as the API takes it; null when it cannot be one. */
export function codeIn(typed: string): string | null {
  const text = toWesternDigits(typed.trim());
  return JOIN_CODE.test(text) ? text.toUpperCase() : null;
}

/** Answers the event with this join code, or 404 when no event has it. */
export const eventByCodePath = (code: string): string =>
  `/v1/admin/events?code=${encodeURIComponent(code)}`;

/** The event's id in that answer; undefined when it is not the expected shape. */
export function readEventId(body: unknown): string | undefined {
  const id = isRecord(body) ? body["eventId"] : undefined;
  return typeof id === "string" && isEventId(id) ? id : undefined;
}

const FAILED: StepAnswer = { kind: "failed" };

/**
 * An event by its exact join code, which opens at once, or else the organizers whose name holds the text. The API audits
 * and limits these reads, so they run when the person asks and never while they type. `pages` is the console's address.
 */
export async function findInConsole(typed: string, pages: string): Promise<StepAnswer> {
  const code = codeIn(typed);
  if (code !== null) {
    const found = await requestJson("GET", eventByCodePath(code));
    const eventId = readEventId(found.body);
    if (eventId !== undefined) {
      const href = `${pages}/events/${eventId}`;
      return { kind: "open", place: { key: href, href, label: code, icon: "calendar" } };
    }
    // "No such event" lets the text be an organizer's name; anything else is no answer.
    if (found.status !== 404) {
      return FAILED;
    }
  }
  const listed = await requestJson("GET", organizersPath({ q: typed, status: "" }));
  const page = listed.ok ? readOrganizerPage(listed.body) : undefined;
  return page === undefined
    ? FAILED
    : {
        kind: "found",
        places: page.organizers.map(({ id, name }) => {
          const href = `${pages}/organizers/${id}`;
          return { key: href, href, label: name, icon: "office" };
        }),
      };
}
