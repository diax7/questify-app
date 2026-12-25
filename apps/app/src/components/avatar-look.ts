import type { Equipment } from "@questify/shared";
import { characterArt, frameArt } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";

/** As shares of the round: how tall a character's picture is, and how far its middle hangs below the round's. */
type Stand = Readonly<{ tall: number; drop: number }>;

/**
 * How each character stands in its round. A bust rises from the lower edge, as tall as its ears and horns allow; a thing
 * hangs in the middle. Measured on the pictures: one that is drawn again is measured again.
 */
const STANDS: Partial<Record<ArtName, Stand>> = {
  "avatar-falcon": { tall: 0.98, drop: 0.054 },
  "avatar-fox": { tall: 0.85, drop: 0.088 },
  "avatar-camel": { tall: 0.98, drop: 0.054 },
  "avatar-owl": { tall: 0.94, drop: 0.072 },
  "avatar-cat": { tall: 0.93, drop: 0.077 },
  "avatar-oryx": { tall: 0.92, drop: 0.081 },
  "avatar-horse": { tall: 0.99, drop: 0.05 },
  "avatar-lantern": { tall: 0.8, drop: 0 },
  "avatar-hat": { tall: 0.56, drop: 0 },
  "treasure-closed": { tall: 0.86, drop: -0.172 },
};
const MIDDLE: Stand = { tall: 0.72, drop: 0 };

/** Every frame leaves 0.664 of its width open; the round reaches a little under its edge. */
const OPENING = 0.71;

export type AvatarLook = Readonly<{
  /** The character: the one that is worn, else the one the player chose. Null when this version has no picture of either. */
  face: ArtName | null;
  /** Shown instead of a character this version does not know. */
  letter: string;
  frame: ArtName | null;
  /** How wide the round is, and in it how tall the character stands and how far below the middle. */
  round: number;
  tall: number;
  drop: number;
}>;

/** The character a player shows, wherever there is room for one picture only. */
export const faceOf = (name: string, equipment: Equipment | undefined): ArtName | null =>
  characterArt(equipment?.character?.visualKey) ?? characterArt(name);

/** What an avatar draws, from the character and the frame its player wears. */
export function avatarLook(
  name: string,
  username: string,
  size: number,
  equipment: Equipment | undefined,
): AvatarLook {
  const face = faceOf(name, equipment);
  const frame = frameArt(equipment?.frame?.visualKey);
  const round = frame === null ? size : size * OPENING;
  const { tall, drop } = (face === null ? undefined : STANDS[face]) ?? MIDDLE;
  return {
    face,
    letter: Array.from(username.trim())[0]?.toUpperCase() ?? "?",
    frame,
    round,
    tall: round * tall,
    drop: round * drop,
  };
}
