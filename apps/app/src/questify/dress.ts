import {
  EMPTY_EQUIPMENT,
  type Equipment,
  type ProfileItem,
  type ProfilePatch,
} from "@questify/shared";

type Things = readonly ProfileItem[];

/** What a player looks like with these on. Of two things for the same place the later one is worn. */
export const dressed = (worn: Equipment | undefined, items: Things): Equipment =>
  items.reduce<Equipment>(
    (look, item) => ({ ...look, [item.kind]: item }),
    worn ?? EMPTY_EQUIPMENT,
  );

/** With these on, to look at them: the plate of a title they wear stays away, so no other name stands beside theirs. */
export function showing(worn: Equipment | undefined, items: Things): Equipment {
  const look = dressed(worn, items);
  return items.some(({ kind }) => kind === "title") ? look : { ...look, title: null };
}

/** The same look a moment earlier: the places of these are free, so each is seen to come. A character comes itself. */
export const before = (look: Equipment, items: Things): Equipment =>
  items.reduce((rest, { kind }) => (kind === "character" ? rest : { ...rest, [kind]: null }), look);

/** What puts them on: each changes its own place and nothing else. */
export const wearing = (items: Things): ProfilePatch =>
  Object.fromEntries(items.map(({ kind, id }) => [`${kind}Id`, id]));

/** Whether they are on. */
export function isWorn(worn: Equipment | undefined, items: Things): boolean {
  const look = dressed(worn, items);
  return items.every(({ kind }) => worn?.[kind]?.id === look[kind]?.id);
}
