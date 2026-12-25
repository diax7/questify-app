import { eventDayOf, formatEventTime, formatLocalDate, type Language } from "@questify/shared";
import { historyKeyOf } from "#src/lib/console-history.ts";
import { SAUDI_ZONE } from "#src/lib/console-questify.ts";
import { readSuspension, type Suspension } from "#src/lib/staff-api.ts";

/** The console's organizers (T-701): its list, one organizer, and an event's suspension and support grants. */
export const ORGANIZERS_API = "/v1/admin/organizers";

type Text = Readonly<{ ar: string | null; en: string | null }>;

export type OrganizerRow = Readonly<{
  id: string;
  name: string;
  slug: string;
  status: string;
  ownerEmail: string | null;
  events: Readonly<{ draft: number; scheduled: number; live: number }>;
}>;

export type HistoryEntry = Readonly<{
  id: string;
  at: string;
  actorType: string;
  action: string;
  bySupport: boolean;
  /** What a person typed for a suspension or its lifting (the entry's reason), else null. */
  reason: string | null;
  /** The event it is about, when it is about one. */
  eventId: string | null;
  /** Both names of an organizer whose owner changed its name. */
  renamed: Readonly<{ from: string; to: string }> | null;
}>;

export type OrganizerDetail = Readonly<{
  organizer: Readonly<{
    id: string;
    name: string;
    slug: string;
    status: string;
    createdAt: string | null;
    suspension: Suspension | null;
  }>;
  team: readonly Readonly<{
    staffUserId: string;
    email: string;
    role: "owner" | "editor";
    limited: number | null;
  }>[];
  events: readonly Readonly<{
    id: string;
    joinCode: string;
    name: Text;
    statusNow: string;
    startsAt: string | null;
    suspension: Suspension | null;
  }>[];
  history: readonly HistoryEntry[];
  ownerEmailChange: OwnerEmailChange | null;
  ownerOtherOrganizers: readonly string[];
}>;

/** The owner's open email change, else the latest one (T-701b). */
export type OwnerEmailChange = Readonly<{
  id: string;
  state: string;
  newEmail: string | null;
  expiresAt: string;
  appliesAt: string | null;
  closedAt: string | null;
  disputedAt: string | null;
}>;

function readOwnerEmailChange(value: unknown): OwnerEmailChange | null {
  if (!isRecord(value) || typeof value["id"] !== "string" || typeof value["state"] !== "string") {
    return null;
  }
  return {
    id: value["id"],
    state: value["state"],
    newEmail: text(value["newEmail"]),
    expiresAt: text(value["expiresAt"]) ?? "",
    appliesAt: text(value["appliesAt"]),
    closedAt: text(value["closedAt"]),
    disputedAt: text(value["disputedAt"]),
  };
}

export type SupportGrant = Readonly<{
  id: string;
  adminEmail: string;
  mine: boolean;
  expiresAt: string;
  /** `view` is read-only (T-712), `edit` can change (T-701). */
  kind: "view" | "edit";
}>;

/** What the console's event page adds for T-701: both suspensions and the live support grants. */
export type EventOversight = Readonly<{
  organizerId: string;
  suspension: Suspension | null;
  organizerSuspension: Suspension | null;
  grants: readonly SupportGrant[];
  history: readonly HistoryEntry[];
}>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;
const text = (value: unknown): string | null => (typeof value === "string" ? value : null);
const count = (value: unknown): number => (typeof value === "number" ? value : 0);
const records = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter(isRecord) : [];

/** The list page's address for a search, a status and a cursor; empty parts are left out. */
export function organizersPath(
  query: Readonly<{ q: string; status: string; cursor?: string | null }>,
): string {
  const params = new URLSearchParams();
  if (query.q.trim() !== "") {
    params.set("q", query.q.trim());
  }
  if (query.status !== "") {
    params.set("status", query.status);
  }
  if (query.cursor !== undefined && query.cursor !== null) {
    params.set("cursor", query.cursor);
  }
  const search = params.toString();
  return search === "" ? ORGANIZERS_API : `${ORGANIZERS_API}?${search}`;
}

export function readOrganizerPage(
  value: unknown,
): Readonly<{ organizers: OrganizerRow[]; nextCursor: string | null }> | undefined {
  if (!isRecord(value) || !Array.isArray(value["organizers"])) {
    return undefined;
  }
  const organizers = records(value["organizers"]).flatMap((row): OrganizerRow[] => {
    const events = isRecord(row["events"]) ? row["events"] : {};
    return typeof row["id"] === "string" && typeof row["name"] === "string"
      ? [
          {
            id: row["id"],
            name: row["name"],
            slug: text(row["slug"]) ?? "",
            status: text(row["status"]) ?? "active",
            ownerEmail: text(row["ownerEmail"]),
            events: {
              draft: count(events["draft"]),
              scheduled: count(events["scheduled"]),
              live: count(events["live"]),
            },
          },
        ]
      : [];
  });
  return { organizers, nextCursor: text(value["nextCursor"]) };
}

function readRenamed(value: unknown): HistoryEntry["renamed"] {
  if (!isRecord(value)) {
    return null;
  }
  const from = text(value["from"]);
  const to = text(value["to"]);
  return from === null || to === null ? null : { from, to };
}

function readHistory(value: unknown): HistoryEntry[] {
  return records(value).flatMap((entry) =>
    typeof entry["id"] === "string" && typeof entry["at"] === "string"
      ? [
          {
            id: entry["id"],
            at: entry["at"],
            actorType: text(entry["actorType"]) ?? "",
            action: text(entry["action"]) ?? "",
            bySupport: entry["bySupport"] === true,
            reason: text(entry["reason"]),
            eventId: text(entry["eventId"]),
            renamed: readRenamed(entry["renamed"]),
          },
        ]
      : [],
  );
}

export function readOrganizerDetail(value: unknown): OrganizerDetail | undefined {
  if (!isRecord(value) || !isRecord(value["organizer"])) {
    return undefined;
  }
  const organizer = value["organizer"];
  if (typeof organizer["id"] !== "string" || typeof organizer["name"] !== "string") {
    return undefined;
  }
  return {
    organizer: {
      id: organizer["id"],
      name: organizer["name"],
      slug: text(organizer["slug"]) ?? "",
      status: text(organizer["status"]) ?? "active",
      createdAt: text(organizer["createdAt"]),
      suspension: readSuspension(organizer["suspension"]),
    },
    team: records(value["team"]).map((member) => ({
      staffUserId: text(member["staffUserId"]) ?? "",
      email: text(member["email"]) ?? "",
      role: member["role"] === "owner" ? "owner" : "editor",
      limited: Array.isArray(member["eventScope"]) ? member["eventScope"].length : null,
    })),
    events: records(value["events"]).flatMap((event) =>
      typeof event["id"] === "string"
        ? [
            {
              id: event["id"],
              joinCode: text(event["joinCode"]) ?? "",
              name: isRecord(event["name"])
                ? { ar: text(event["name"]["ar"]), en: text(event["name"]["en"]) }
                : { ar: null, en: null },
              statusNow: text(event["statusNow"]) ?? "draft",
              startsAt: text(event["startsAt"]),
              suspension: readSuspension(event["suspension"]),
            },
          ]
        : [],
    ),
    history: readHistory(value["history"]),
    ownerEmailChange: readOwnerEmailChange(value["ownerEmailChange"]),
    ownerOtherOrganizers: Array.isArray(value["ownerOtherOrganizers"])
      ? value["ownerOtherOrganizers"].filter((name): name is string => typeof name === "string")
      : [],
  };
}

/** Whether an entry changed something. An admin's look at a page is kept too, but only the Admin log shows it. */
export const didSomething = ({ action }: HistoryEntry): boolean =>
  historyKeyOf(action) !== "console.history.read";

type OrganizerEvent = OrganizerDetail["events"][number];
const NEARNESS = ["live", "scheduled", "draft"];

/** An organizer's events as the team looks for them: live, then the next to start, then drafts, then the latest over. */
export function byNearness(events: readonly OrganizerEvent[]): readonly OrganizerEvent[] {
  const rank = ({ statusNow }: OrganizerEvent) => {
    const at = NEARNESS.indexOf(statusNow);
    return at === -1 ? NEARNESS.length : at;
  };
  // Drafts without a start stand after those with one, and an event that is over shows its latest first.
  const start = ({ startsAt }: OrganizerEvent) =>
    startsAt === null ? Number.MAX_SAFE_INTEGER : Date.parse(startsAt);
  return events.toSorted(
    (a, b) =>
      rank(a) - rank(b) ||
      (rank(a) === NEARNESS.length ? start(b) - start(a) : start(a) - start(b)),
  );
}

/** The T-701 part of the console event answer (`{ event: view }`), read beside T-210's own reader. */
export function readEventOversight(view: unknown): EventOversight | undefined {
  if (!isRecord(view) || !isRecord(view["event"])) {
    return undefined;
  }
  const event = view["event"];
  const organizer = isRecord(event["organizer"]) ? event["organizer"] : {};
  if (typeof organizer["id"] !== "string") {
    return undefined;
  }
  return {
    organizerId: organizer["id"],
    suspension: readSuspension(event["suspension"]),
    organizerSuspension: readSuspension(event["organizerSuspension"]),
    grants: records(view["supportGrants"]).flatMap((grant) =>
      typeof grant["id"] === "string" && typeof grant["expiresAt"] === "string"
        ? [
            {
              id: grant["id"],
              adminEmail: text(grant["adminEmail"]) ?? "",
              mine: grant["mine"] === true,
              expiresAt: grant["expiresAt"],
              kind: grant["kind"] === "edit" ? ("edit" as const) : ("view" as const),
            },
          ]
        : [],
    ),
    history: readHistory(view["history"]),
  };
}

/** A moment as every page of Questify shows one: weekday, date and 24-hour time, in Saudi time and saying so (CP21). */
export const clockOf = (iso: string, language: Language): string =>
  formatEventTime(new Date(iso), SAUDI_ZONE, language);

/** A day as a fact beside other facts, where the hour says nothing: "24 Dec 2026", in Saudi time. */
export const dayOf = (iso: string, language: Language): string =>
  formatLocalDate(eventDayOf(new Date(iso), SAUDI_ZONE, 0), language);
