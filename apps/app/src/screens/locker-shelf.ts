import {
  AVATARS,
  EMPTY_EQUIPMENT,
  type AchievementReward,
  type Avatar,
  type Equipment,
  type LevelRewards,
  type LockerEntry,
  type ProfileItem,
  type ProfilePatch,
} from "@questify/shared";

export type Kind = ProfileItem["kind"];

/** What the phone knows of a player's things: all they own, and all there is to earn (null where that could not be read). */
export type Locker = Readonly<{ entries: readonly LockerEntry[]; rewards: LevelRewards | null }>;

/** One thing on the shelf. */
export type Thing = Readonly<
  { key: string } & (
    | { what: "starter"; avatar: Avatar }
    /** Takes off what is worn in this place. */
    | { what: "none" }
    | { what: "own"; entry: LockerEntry }
    /** Not theirs yet: it waits at a post of the road, or behind an achievement. */
    | { what: "level"; item: ProfileItem; level: number; xpFrom: number }
    | { what: "achievement"; item: ProfileItem; reward: AchievementReward }
  )
>;

const NONE: Thing = { key: "none", what: "none" };
const STARTERS: readonly Thing[] = AVATARS.map((avatar) => ({
  key: avatar,
  what: "starter",
  avatar,
}));

/** What a player can still earn of one kind: first along the road, then with achievements. */
function waiting(kind: Kind, { entries, rewards }: Locker): readonly Thing[] {
  if (rewards === null) return [];
  const own = new Set(entries.map(({ item }) => item.id));
  const isAhead = (item: ProfileItem, owned: boolean) =>
    item.kind === kind && !owned && !own.has(item.id);
  const levels = rewards.levels.flatMap(({ level, xpFrom, item, owned }): Thing[] =>
    item !== null && isAhead(item, owned)
      ? [{ key: item.id, what: "level", item, level, xpFrom }]
      : [],
  );
  const achievements = rewards.achievements.flatMap((reward): Thing[] =>
    isAhead(reward.item, reward.owned)
      ? [{ key: reward.item.id, what: "achievement", item: reward.item, reward }]
      : [],
  );
  return [...levels, ...achievements];
}

/**
 * The shelf of one kind: what was earned, the newest first, what everybody has, and then what waits, the nearest first.
 * What can be taken off again stands in front.
 */
export function shelfOf(kind: Kind, locker: Locker): readonly Thing[] {
  const own = locker.entries
    .filter(({ item }) => item.kind === kind)
    .map((entry): Thing => ({ key: entry.item.id, what: "own", entry }));
  const ahead = waiting(kind, locker);
  return kind === "character" ? [...own, ...STARTERS, ...ahead] : [NONE, ...own, ...ahead];
}

/** The thing itself; nothing for a character everybody has, and for "none". */
export function itemOf(thing: Thing): ProfileItem | null {
  if (thing.what === "own") return thing.entry.item;
  return thing.what === "level" || thing.what === "achievement" ? thing.item : null;
}

export const isTheirs = ({ what }: Thing): boolean => what !== "level" && what !== "achievement";

/** What choosing it changes; nothing for what is not theirs yet. */
export function patchOf(kind: Kind, thing: Thing): ProfilePatch {
  if (thing.what === "starter") return { avatar: thing.avatar };
  return isTheirs(thing) ? { [`${kind}Id`]: itemOf(thing)?.id ?? null } : {};
}

/** Whether it is what stands on the stage in its place. */
export function isOn(
  kind: Kind,
  thing: Thing,
  look: Readonly<{ name: string; equipment: Equipment }>,
): boolean {
  const worn = look.equipment[kind];
  if (thing.what === "starter") return worn === null && look.name === thing.avatar;
  return (itemOf(thing)?.id ?? null) === (worn?.id ?? null);
}

const KINDS: readonly Kind[] = ["character", "frame", "title"];

/** What a player looks like with an unsaved change. */
export function drafted(
  worn: Equipment | undefined,
  draft: ProfilePatch,
  entries: readonly LockerEntry[],
): Equipment {
  const look = { ...(worn ?? EMPTY_EQUIPMENT) };
  for (const kind of KINDS) {
    const id = draft[`${kind}Id`];
    if (id !== undefined) look[kind] = entries.find(({ item }) => item.id === id)?.item ?? null;
  }
  return draft.avatar === undefined ? look : { ...look, character: null };
}
