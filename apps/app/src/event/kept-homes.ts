import { OWNER_KEY } from "#src/api/session.ts";
import { readHome, type Home } from "#src/event/home-api.ts";
import type { KeyValueStore, Recent } from "#src/event/launch.ts";

/**
 * The last Home of each event on this phone, as the server sent it, so the app opens on the event at once and without a
 * connection. It is the player's own page and nobody else's: the ranking, which names other people, is never kept.
 */
export const HOMES_KEY = "questify.homes";

/** Few people are in more events than this at a time, and a phone keeps no more than it needs. */
const MOST = 3;

type Kept = Readonly<{ at: number; body: unknown }>;
type Homes = Readonly<Record<string, Kept>>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isKept = (value: unknown): value is Kept =>
  isRecord(value) && typeof value["at"] === "number";

/** What is kept, or nothing for anything unreadable: a broken entry must never block the launch. */
async function readKept(store: KeyValueStore): Promise<Homes> {
  try {
    const value: unknown = JSON.parse((await store.getItem(HOMES_KEY)) ?? "{}");
    return isRecord(value)
      ? Object.fromEntries(
          Object.entries(value).filter((entry): entry is [string, Kept] => isKept(entry[1])),
        )
      : {};
  } catch {
    return {};
  }
}

/**
 * Changes what is kept. Without a signed-in player the phone belongs to nobody and keeps nothing; and a sign-out can
 * empty the phone while a change is still on its way, so what was written after it goes again.
 */
async function change(store: KeyValueStore, by: (homes: Homes) => Homes): Promise<void> {
  const owner = () => store.getItem(OWNER_KEY).catch(() => null);
  const before = await owner();
  if (before === null) return;
  const homes = by(await readKept(store));
  await store.setItem(HOMES_KEY, JSON.stringify(homes)).catch(() => undefined);
  if ((await owner()) !== before) await store.removeItem(HOMES_KEY).catch(() => undefined);
}

/** Keeps an event's Home as the server just sent it; the events read longest ago make room. */
export const keepHome = (
  store: KeyValueStore,
  eventId: string,
  body: unknown,
  now: number,
): Promise<void> =>
  change(store, ({ [eventId]: _before, ...others }) => {
    const newest = Object.entries(others)
      .sort(([, a], [, b]) => b.at - a.at)
      .slice(0, MOST - 1);
    return { ...Object.fromEntries(newest), [eventId]: { at: now, body } };
  });

/** Drops an event's Home, once the server says the event is no longer the player's or is unavailable. */
export const dropHome = (store: KeyValueStore, eventId: string): Promise<void> =>
  change(store, ({ [eventId]: _gone, ...rest }) => rest);

/** The event's Home as last seen on this phone, checked like a fresh answer: this build may be newer than the copy. */
export async function keptHome(store: KeyValueStore, eventId: string): Promise<Home | undefined> {
  return readHome((await readKept(store))[eventId]?.body);
}

/** Whether the player is in and the event is on now, by the dates it had when its Home was last read. */
function isOn({ event, standing }: Home, now: number): boolean {
  const begun =
    event.statusNow === "live" ||
    (event.statusNow === "scheduled" && Date.parse(event.startsAt ?? "") <= now);
  return standing.status === "active" && begun && now < Date.parse(event.endsAt ?? "");
}

/**
 * The event the app can open on without asking the server first (FR-624, FR-1610): on now by its kept dates, the one
 * opened most recently on this phone. Null when the phone knows of none: then only the server can say.
 */
export async function keptLaunchEvent(
  store: KeyValueStore,
  recent: Recent,
  now: number,
): Promise<string | null> {
  const on = Object.entries(await readKept(store))
    .filter(([, { body }]) => {
      const home = readHome(body);
      return home !== undefined && isOn(home, now);
    })
    .map(([eventId, { at }]) => ({ eventId, at: recent[eventId] ?? at }))
    .sort((a, b) => b.at - a.at);
  return on[0]?.eventId ?? null;
}
