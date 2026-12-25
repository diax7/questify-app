import { DEFAULT_TERMS, readEventTerms, type EventTerms } from "@questify/shared";
import { readActivation, type ActivationView } from "#src/lib/activation.ts";
import type { EventStatus, EventView } from "#src/lib/events.ts";
import { invitationsOpen } from "#src/lib/invitations.ts";
import { isRecord } from "#src/lib/is-record.ts";
import type { Changed, PostResult } from "#src/lib/post-json.ts";
import { SESSION_COOKIE, readSuspension, type Suspension } from "#src/lib/staff-api.ts";

export type EventFrameRequest = Readonly<{
  apiOrigin: string;
  organizerId: string;
  eventId: string;
  sessionToken: string | undefined;
  /** The browser's chain as the edge sent it, so the API sees the real client here too. */
  forwardedFor: string | null;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}>;

/** What the menu and the page titles say about the event: its name, its pictures, and where it stands in its life. */
export type EventFacts = Readonly<
  Pick<EventView, "name" | "statusNow" | "startsAt" | "endsAt" | "timezone"> & {
    /** The pictures its organizer uploaded for it, by their ids; null without one. */
    banner: string | null;
    logo: string | null;
  }
>;

/** When the clock alone moves the event on: at its start while it is scheduled, at its end while it is live. */
export function movesOnAt({ statusNow, startsAt, endsAt }: EventFacts): number | null {
  const moment = { scheduled: startsAt, live: endsAt, draft: null, ended: null, archived: null };
  const next = moment[statusNow];
  return next === null ? null : Date.parse(next);
}

/**
 * Whether a saved change alters what the frame shows: the event itself (its name, its times), its picture, its end, its
 * words, or where it stands with Questify. A deleted event has no frame left to read. `api` is the event's own address.
 */
export function changesFrame(api: string, { method, path }: Changed): boolean {
  const own = path.split("?")[0];
  return own === api
    ? method !== "DELETE"
    : ["/branding", "/end", "/activation", "/terms"].some((part) => own === `${api}${part}`);
}

/** What the frame of an event's pages shows, read once for all of them. */
export type EventFrame = Readonly<{
  /** The event's own words (FR-942). */
  terms: EventTerms;
  /** Questify's suspension of it, with the reason (T-701, Q-372). */
  suspension: Suspension | null;
  /** Whether this server stores images, so the event pages show their image fields (ADR-829). */
  photos: boolean;
  /** null when the event could not be read; its pages then say so themselves. */
  facts: EventFacts | null;
  /** Where it stands with Questify (T-210); null when that could not be read. */
  activation: ActivationView["state"] | null;
  /** Whether the Big screen is unlocked. True when that could not be read: the page itself knows, and says so. */
  bigScreen: boolean;
  /** Whether Questify's invitations are open to this event. */
  invitations: boolean;
}>;

const PLAIN_FRAME: EventFrame = {
  terms: DEFAULT_TERMS,
  suspension: null,
  photos: false,
  facts: null,
  activation: null,
  bigScreen: true,
  invitations: false,
};

const STATUSES: ReadonlySet<unknown> = new Set<EventStatus>([
  "draft",
  "scheduled",
  "live",
  "ended",
  "archived",
]);

const isText = (value: unknown): value is string => typeof value === "string";
const isDate = (value: unknown): value is string =>
  isText(value) && !Number.isNaN(Date.parse(value));

function pictureOf(branding: unknown, part: "banner" | "logo"): string | null {
  const id = isRecord(branding) ? branding[part] : undefined;
  return isText(id) ? id : null;
}

function factsOf(event: Record<string, unknown>): EventFacts | null {
  const { name, statusNow, startsAt, endsAt, timezone, branding } = event;
  return isRecord(name) &&
    STATUSES.has(statusNow) &&
    isDate(startsAt) &&
    isDate(endsAt) &&
    isText(timezone)
    ? {
        name: {
          ar: isText(name["ar"]) ? name["ar"] : null,
          en: isText(name["en"]) ? name["en"] : null,
        },
        statusNow: statusNow as EventStatus,
        startsAt,
        endsAt,
        timezone,
        banner: pictureOf(branding, "banner"),
        logo: pictureOf(branding, "logo"),
      }
    : null;
}

type Reader = (path: string) => Promise<PostResult>;

/** Reads under the event's address with the staff session, server to server. No answer reads as a dropped connection. */
function readerFor(request: EventFrameRequest, sessionToken: string): Reader {
  const headers = new Headers({ cookie: `${SESSION_COOKIE}=${sessionToken}` });
  if (request.forwardedFor !== null) {
    headers.set("x-forwarded-for", request.forwardedFor);
  }
  const event = `/v1/organizers/${encodeURIComponent(request.organizerId)}/events/${encodeURIComponent(request.eventId)}`;
  return async (path) => {
    try {
      const response = await (request.fetchImpl ?? fetch)(`${request.apiOrigin}${event}${path}`, {
        headers,
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(request.timeoutMs ?? 5_000),
      });
      const body: unknown = await response.json().catch(() => undefined);
      return { ok: response.ok, body, status: response.status };
    } catch {
      return { ok: false, body: undefined, status: 0 };
    }
  };
}

function ownParts(
  result: PostResult,
): Pick<EventFrame, "terms" | "suspension" | "photos" | "facts"> {
  const event = isRecord(result.body) ? result.body["event"] : undefined;
  if (!result.ok || !isRecord(event)) {
    return PLAIN_FRAME;
  }
  return {
    terms: readEventTerms(event["terms"]),
    suspension: readSuspension(event["suspension"]),
    photos: event["photos"] === true,
    facts: factsOf(event),
  };
}

function standingOf(result: PostResult): Pick<EventFrame, "activation" | "bigScreen"> {
  const body = isRecord(result.body) ? result.body["activation"] : undefined;
  const view = result.ok ? readActivation(body) : undefined;
  return {
    activation: view?.state ?? PLAIN_FRAME.activation,
    bigScreen: view?.addons.includes("bigScreen") ?? PLAIN_FRAME.bigScreen,
  };
}

/**
 * What the frame of an event's pages shows, in three reads side by side, with the staff session. Anything but a good
 * answer (signed out, not a member, API down, slow) leaves that part plain: each page shows its own refusal, and a name
 * in a menu is never worth blocking the page for.
 */
export async function fetchEventFrame(request: EventFrameRequest): Promise<EventFrame> {
  if (request.sessionToken === undefined || request.sessionToken === "") {
    return PLAIN_FRAME;
  }
  const read = readerFor(request, request.sessionToken);
  const [event, activation, campaigns] = await Promise.all([
    read(""),
    read("/activation"),
    read("/invitation-campaigns"),
  ]);
  if (!event.ok) {
    const why = event.status === 0 ? "could not be reached" : `answered ${event.status}`;
    // oxlint-disable-next-line no-console -- server log: the only trace of a page that fell back to the default words
    console.warn(`event frame not read: event ${request.eventId} ${why}`);
  }
  return {
    ...ownParts(event),
    ...standingOf(activation),
    invitations: invitationsOpen(campaigns),
  };
}
