import type { KeyValueStore } from "#src/event/launch.ts";

/**
 * The events this phone has opened for its player before their winners were known. Only theirs come by themselves, once
 * (FR-407): what was known before a phone first opened an event stands in its place (ADR-877, 4). It is this player's
 * alone and goes when they sign out.
 */
export const FINALES_KEY = "questify.finales-ahead";

/** More events than anybody is in. */
const MOST = 200;

async function aheadIn(store: KeyValueStore): Promise<readonly string[]> {
  try {
    const kept: unknown = JSON.parse((await store.getItem(FINALES_KEY)) ?? "[]");
    return Array.isArray(kept) ? kept.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

const keep = (store: KeyValueStore, ids: readonly string[]): Promise<void> =>
  store.setItem(FINALES_KEY, JSON.stringify(ids.slice(-MOST))).catch(() => undefined);

export const finaleAhead = async (store: KeyValueStore, eventId: string): Promise<boolean> =>
  (await aheadIn(store)).includes(eventId);

/** The event has no winners yet: they will be news on this phone. */
export async function awaitFinale(store: KeyValueStore, eventId: string): Promise<void> {
  const ids = await aheadIn(store);
  if (!ids.includes(eventId)) await keep(store, [...ids, eventId]);
}

/** Its player sees the winners. A phone that cannot keep it shows them once more after a restart, never twice in a row. */
export async function noteFinale(store: KeyValueStore, eventId: string): Promise<void> {
  await keep(
    store,
    (await aheadIn(store)).filter((id) => id !== eventId),
  );
}
