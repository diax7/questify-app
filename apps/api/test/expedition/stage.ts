import type { Bilingual, Caller, Owner } from "#test/expedition/client";
import type { Clock } from "#test/expedition/clock";
import type { PlayerName, Players, Staff, StaffName } from "#test/expedition/people";
import type { TestApp } from "#test/support/auth-app";

/** What every part of the seed works with: the database's owner, the running app, the clock and the people. */
export type Stage = Readonly<{
  owner: Owner;
  test: TestApp;
  clock: Clock;
  players: Players;
  staff: Staff;
  /** A staff member, signed in once and kept. */
  staffAs: (name: StaffName) => Promise<Caller>;
  /** A player, signed in once and kept. */
  playerAs: (name: PlayerName) => Promise<Caller>;
  openPairing: (kind: string) => Promise<Readonly<{ code: string; page: Caller }>>;
}>;

export type EventRef = Readonly<{ orgId: string; eventId: string }>;
export const eventUrl = ({ orgId, eventId }: EventRef): string =>
  `/v1/organizers/${orgId}/events/${eventId}`;

/** One value of a query that must find it. */
export async function one<T>(owner: Owner, sql: string, values: readonly unknown[]): Promise<T> {
  const { rows } = await owner.query<Record<string, T>>(sql, [...values]);
  const value = rows[0] === undefined ? undefined : Object.values(rows[0])[0];
  if (value === undefined || value === null) throw new Error(`Nothing found by: ${sql}`);
  return value;
}

type OrganizerWords = Readonly<{ name: string; slug: string; since: Date }>;
/** An organizer as its owner starts it, with the documents in force accepted; `since` is the day that happened. */
export async function createOrganizer(
  { owner }: Stage,
  creator: Caller,
  { name, slug, since }: OrganizerWords,
): Promise<string> {
  const { rows } = await owner.query<{ document: string; version: string }>(
    "SELECT document, version FROM legal_in_force_rows()",
  );
  const version = (document: string) => rows.find((row) => row.document === document)?.version;
  const { organizerId } = await creator<{ organizerId: string }>("POST", "/v1/staff/organizers", {
    name,
    accept: {
      terms: version("organizer_terms"),
      dpa: version("organizer_dpa"),
      contentRules: version("organizer_content_rules"),
    },
  });
  await owner.query("UPDATE organizer SET slug = $2, created_at = $3 WHERE id = $1", [
    organizerId,
    slug,
    since,
  ]);
  await owner.query("UPDATE organizer_member SET created_at = $2 WHERE organizer_id = $1", [
    organizerId,
    since,
  ]);
  return organizerId;
}

type EventWords = Readonly<{
  name: Bilingual;
  venue: Bilingual;
  code: string;
  startsAt: Date;
  endsAt: Date;
  kind?: "physical" | "virtual" | "workplace";
  access?: "public" | "unlisted" | "private";
  cityId?: string;
  interests?: readonly string[];
  venuePin?: Readonly<{ lat: number; lng: number }>;
}>;

const DAY = 24 * 60;
/** When a team wrote an event: 24 days before it starts, or in the last days when it is still further ahead. */
function writtenAt({ now, ago }: Clock, startsAt: Date): Date {
  const ahead = (startsAt.getTime() - now.getTime()) / 60_000;
  return ago(Math.max(24 * DAY - ahead, DAY + ahead / 100));
}

/** A draft event with a readable join code: the app draws codes at random. */
export async function createEvent(
  { owner, clock }: Stage,
  orgId: string,
  creator: Caller,
  { code, startsAt, endsAt, access = "public", ...words }: EventWords,
): Promise<EventRef> {
  const { event } = await creator<{ event: { id: string } }>(
    "POST",
    `/v1/organizers/${orgId}/events`,
    {
      kind: "physical",
      access,
      joinMethods: ["code", "qr", "link", ...(access === "public" ? ["public_list"] : [])],
      timezone: "Asia/Riyadh",
      dayStartHour: 4,
      startsAt: clock.local(startsAt),
      endsAt: clock.local(endsAt),
      ...words,
    },
  );
  await owner.query("UPDATE event SET join_code = $2, created_at = $3 WHERE id = $1", [
    event.id,
    code,
    writtenAt(clock, startsAt),
  ]);
  return { orgId, eventId: event.id };
}

/** The owner's request and Questify's answer, then the clock's own step to "live" when the start has passed. */
export async function activateEvent(
  stage: Stage,
  event: EventRef,
  by: StaffName,
  addons: readonly string[] = [],
): Promise<void> {
  await (
    await stage.staffAs(by)
  )("POST", `${eventUrl(event)}/activation`, {});
  await (
    await stage.staffAs("admin")
  )("POST", `/v1/admin/events/${event.eventId}/activate`, { limit: { mode: "none" }, addons });
  await stage.owner.query("SELECT advance_event_lifecycle()");
}
