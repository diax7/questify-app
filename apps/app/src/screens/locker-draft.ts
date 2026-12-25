import {
  EMPTY_EQUIPMENT,
  checkUsername,
  type ProfileItem,
  type ProfilePatch,
} from "@questify/shared";
import type { Me } from "#src/auth/player.tsx";

/** One more thing tried on, whatever else is. A starter portrait and an earned character stand in the same place. */
export function fitted(draft: ProfilePatch, patch: ProfilePatch): ProfilePatch {
  const next = { ...draft, ...patch };
  if ("avatar" in patch) delete next.characterId;
  if ("characterId" in patch) delete next.avatar;
  return next;
}

const idOf = (item: ProfileItem | null): string | null => item?.id ?? null;

/** What the profile holds, in the words of a change. Behind an earned character the starter portrait is not worn. */
function heldBy({ username, avatar, equipment }: Me): Readonly<Record<string, unknown>> {
  const { character, frame, title } = equipment ?? EMPTY_EQUIPMENT;
  return {
    username,
    avatar: character === null ? avatar : null,
    characterId: idOf(character),
    frameId: idOf(frame),
    titleId: idOf(title),
  };
}

/** A name as the server writes it, however it was typed. */
function written(typed: string): string {
  const name = checkUsername(typed);
  return name.ok ? name.username : typed;
}

/** What of a change the profile does not hold yet: nothing is left once it is saved, however one came to know. */
export function unsavedOf(me: Me, change: ProfilePatch): ProfilePatch {
  const held = heldBy(me);
  const isLeft = ([key, value]: [string, unknown]) =>
    (key === "username" ? written(String(value)) : value) !== held[key];
  return Object.fromEntries(Object.entries(change).filter(isLeft));
}

export const isSaved = (me: Me, change: ProfilePatch): boolean =>
  Object.keys(unsavedOf(me, change)).length === 0;
