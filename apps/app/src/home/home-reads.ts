import type { CurrencyIcon } from "@questify/shared";
import type { Session } from "#src/api/session.ts";
import { keptTerms } from "#src/config/remote.ts";
import { knownIcon } from "#src/event/amount.ts";
import type { Home } from "#src/event/home-api.ts";
import { keptHome } from "#src/event/kept-homes.ts";
import {
  readMyEvents,
  readRecent,
  type KeyValueStore,
  type MyEvent,
  type Recent,
} from "#src/event/launch.ts";
import { shopClosed } from "#src/event/shop-window.ts";
import { ownPicture } from "#src/home/own-picture.ts";
import type { Bilingual } from "#src/i18n/text.ts";
import { fetchInvitations, type Invitation } from "#src/join/join-api.ts";
import { isText } from "#src/operator/operator-api.ts";

/** What the player has in an event: `spendable` is the balance of its shop, else it is all that was earned there. */
export type HomePoints = Readonly<{
  amount: number;
  spendable: boolean;
  /** The event's own picture for them (FR-404). */
  icon: CurrencyIcon;
}>;

/** An event of the player's with what Home shows of it beside its name and its time. */
export type HomeEvent = MyEvent &
  Readonly<{
    /** Its place in words. */
    venue: Bilingual;
    /** Null before the first of them. */
    points: HomePoints | null;
    /** The player tries it out before it is real (T-211). */
    rehearsal: boolean;
    /** Where the event's own picture is; null for one without, which has a place of ours for its cover. */
    banner: string | null;
  }>;

export type MyEventsRead = Readonly<{
  events: readonly HomeEvent[];
  /** When each event was last opened on this phone. */
  recent: Recent;
  /** How far the server's clock is ahead of this phone's; 0 where nobody says. */
  clockOffsetMs: number;
}>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** What this phone knows of an event's points: whether there is an open shop to spend them in, and their picture. */
type Known = Readonly<{ shop: boolean; icon: CurrencyIcon }>;
const NEVER_THERE: Known = { shop: false, icon: "coin" };

const hasShop = ({ shopWindow }: Home): boolean => shopWindow !== null && !shopClosed(shopWindow);

async function iconOf(store: KeyValueStore, eventId: string): Promise<CurrencyIcon> {
  const terms = await keptTerms(store, eventId);
  return terms === undefined ? NEVER_THERE.icon : knownIcon(terms.currency.icon);
}

async function knownOf(store: KeyValueStore, eventId: string): Promise<Known> {
  const [home, icon] = await Promise.all([keptHome(store, eventId), iconOf(store, eventId)]);
  return { shop: home !== undefined && hasShop(home), icon };
}

/**
 * The number the event itself shows: what is left to spend while its shop is open, else what was earned in all. A phone
 * that has not opened the event yet knows of no shop.
 */
function pointsOf(
  { score, balance }: Readonly<{ score?: unknown; balance?: unknown }>,
  { shop, icon }: Known,
): HomePoints | null {
  const amount = shop ? balance : score;
  if (typeof amount !== "number") return null;
  return shop || amount > 0 ? { amount, spendable: shop, icon } : null;
}

const NOWHERE: Bilingual = { ar: null, en: null };

/** One event of the list with the rest of its row. */
function homeEvent(event: MyEvent, row: Record<string, unknown>, known: Known): HomeEvent {
  return {
    ...event,
    venue: isText(row["venue"]) ? row["venue"] : NOWHERE,
    points: pointsOf(row, known),
    rehearsal: row["rehearsal"] === true,
    banner: ownPicture(event.joinCode, row["branding"]),
  };
}

/** The rows of the answer by the event they are about. */
function rowsOf(body: unknown): ReadonlyMap<unknown, Record<string, unknown>> {
  const rows = isRecord(body) && Array.isArray(body["events"]) ? body["events"] : [];
  return new Map(rows.filter(isRecord).map((row) => [row["id"], row]));
}

/** A phone can be hours wrong, and an event would be over before it was: every answer says when it was given. */
function clockOffsetOf(headers: Headers): number {
  const given = Date.parse(headers.get("date") ?? "");
  // A browser hides that header from a page of another address.
  return Number.isNaN(given) ? 0 : given - Date.now();
}

/**
 * The player's events (`GET /v1/me/events`) and when each was last opened on this phone, or null when the read fails: a
 * failed read is never an empty list.
 */
export async function loadMyEvents(
  session: Pick<Session, "request">,
  store: KeyValueStore,
): Promise<MyEventsRead | null> {
  // The phone's own notes do not wait for the server's answer.
  const [answer, recent] = await Promise.all([
    session.request({ method: "GET", path: "/v1/me/events" }),
    readRecent(store),
  ]);
  const listed = answer.kind === "ok" ? readMyEvents(answer.body) : undefined;
  if (answer.kind !== "ok" || listed === undefined) return null;
  const clockOffsetMs = clockOffsetOf(answer.headers);
  const rows = rowsOf(answer.body);
  const events = listed.map(async (event) =>
    homeEvent(
      event,
      rows.get(event.id) ?? {},
      recent[event.id] === undefined ? NEVER_THERE : await knownOf(store, event.id),
    ),
  );
  return { events: await Promise.all(events), recent, clockOffsetMs };
}

/** An event as its own Home last said it is. */
function fromHome(home: Home, icon: CurrencyIcon): HomeEvent {
  const { event, standing } = home;
  const { locationPrompt: _onlyInside, ...shown } = event;
  return {
    ...shown,
    // Neither is in an event's Home: the name stands without the code, and the cover is ours until the list is here.
    joinCode: "",
    banner: null,
    status: standing.status,
    waitlisted: standing.status === "pending" && standing.waitlisted,
    points: standing.status === "active" ? pointsOf(standing, { shop: hasShop(home), icon }) : null,
  };
}

/** The events that were opened on this phone, as they were then: what Home stands on until the server has answered. */
export async function keptMyEvents(store: KeyValueStore): Promise<MyEventsRead | null> {
  const recent = await readRecent(store);
  const kept = async (id: string): Promise<readonly HomeEvent[]> => {
    const home = await keptHome(store, id);
    return home === undefined ? [] : [fromHome(home, await iconOf(store, id))];
  };
  const events = (await Promise.all(Object.keys(recent).map(kept))).flat();
  return events.length === 0 ? null : { events, recent, clockOffsetMs: 0 };
}

/** The player's invitations (FR-133), or null when they cannot be read. */
export async function loadInvitations(
  session: Pick<Session, "request">,
): Promise<readonly Invitation[] | null> {
  const answer = await fetchInvitations(session);
  return answer.kind === "list" ? answer.invitations : null;
}
