import { keptPerEvent } from "#src/event/kept-per-event.ts";

/**
 * What this phone remembers of each event's trail: the quests whose lanterns it has already shown burning, so one that
 * was just finished can catch light in front of the player, and whether they read the quests as a list. It is this
 * player's alone and goes when they sign out.
 */
export const TRAILS_KEY = "questify.trails";

export type TrailMemory = Readonly<{
  /** Undefined on the first visit. */
  lit?: readonly string[];
  /** Undefined until the player has chosen. */
  list?: boolean;
}>;

export const {
  use: useTrailMemory,
  empty: emptyTrails,
  recall: recallTrail,
  change: noteTrail,
} = keptPerEvent<TrailMemory>(TRAILS_KEY, ({ lit, list }) => ({
  ...(Array.isArray(lit) ? { lit: lit.filter((id) => typeof id === "string") } : {}),
  ...(typeof list === "boolean" ? { list } : {}),
}));

type Stage = Readonly<{
  resetsAt: string | null;
  quests: readonly Readonly<{ id: string; state: string }>[];
}>;

/**
 * The lanterns that burn, as the phone notes them. In a stage that starts again each day or week (FR-236) a lantern burns
 * until then, so today's is another one than yesterday's, also for a player who has not seen it go out in between.
 */
const burning = (stages: readonly Stage[]) =>
  stages.flatMap(({ resetsAt, quests }) =>
    quests
      .filter(({ state }) => state === "done")
      .map(({ id }) => ({ id, note: resetsAt === null ? id : `${id} ${resetsAt}` })),
  );

/**
 * The quests finished since this phone last showed the trail, in its order. None on the first visit, but for the first lantern
 * of all: many earn it by a scan before they have seen the trail, and it catches light in front of them too.
 */
export function newlyLit(
  stages: readonly Stage[],
  lit: readonly string[] | undefined,
): readonly string[] {
  const now = burning(stages);
  const seen = lit ?? (now.length === 1 ? [] : now.map(({ note }) => note));
  return now.filter(({ note }) => !seen.includes(note)).map(({ id }) => id);
}

/** Of several, the one whose page the player had open catches light in front of them; else the last on the road. */
export function lastOf(fresh: readonly string[], opened: string | null): string | null {
  if (opened !== null && fresh.includes(opened)) return opened;
  return fresh.at(-1) ?? null;
}

export const litOf = (stages: readonly Stage[]): readonly string[] =>
  burning(stages).map(({ note }) => note);

/** Whether the lit lanterns are others than the ones remembered. */
export const sameLit = (one: readonly string[], other: readonly string[] | undefined): boolean =>
  other !== undefined && one.length === other.length && one.every((id) => other.includes(id));
