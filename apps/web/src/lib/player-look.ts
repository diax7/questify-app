import { characterArt, frameArt } from "#src/lib/art-meaning.ts";
import { WEB_ART, type WebArtName } from "#src/lib/art-names.ts";

/** As shares of the round: how tall a character's picture is, and how far its middle hangs below the round's. */
export type Stand = Readonly<{ tall: number; drop: number }>;

/**
 * How each character stands in its round, as the app draws it (`apps/app/src/components/avatar-look.ts`): a bust rises
 * from the lower edge, a thing hangs in the middle.
 */
const STANDS: Partial<Record<WebArtName, Stand>> = {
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

/**
 * What a player wears, as an answer says it (migration 0256). A server from before says less: `name` is then one of the
 * free avatars, and nothing is said of a frame.
 */
export type Worn = Readonly<{
  /** The key of an earned character or of a free avatar. */
  name: string;
  username: string;
  /** The key of the frame around it. */
  frame?: string | null | undefined;
  /** The address of a picture of their own, which stands instead of the character. */
  photo?: string | null | undefined;
}>;

/** A picture that stands for a player, and how it stands in its round: a picture of their own fills it (`stand` null). */
export type Figure = Readonly<{ src: string; stand: Stand | null }>;

export type PlayerLook = Readonly<{
  /** Null leaves the letter, so the round is never empty. */
  figure: Figure | null;
  /** Null for somebody without a name, or for nobody: the outline of a person stands for them. */
  letter: string | null;
  /** The picture of the frame around it. */
  ring: string | null;
}>;

/**
 * What stands for a player: their own picture, else the character, else the first letter of their name, and the frame
 * around it. A key this version does not know counts as none, and so does a picture that could not be loaded (`lost`).
 */
export function playerLook(worn: Worn, lost: readonly string[] = []): PlayerLook {
  const frame = frameArt(worn.frame ?? "");
  const ring = frame === null ? null : WEB_ART[frame];
  return {
    figure: figureOf(worn, lost),
    letter: Array.from(worn.username.trim())[0]?.toUpperCase() ?? null,
    ring: ring !== null && lost.includes(ring) ? null : ring,
  };
}

function figureOf({ name, photo }: Worn, lost: readonly string[]): Figure | null {
  const character = characterArt(name);
  const figures: readonly (Figure | null)[] = [
    photo ? { src: photo, stand: null } : null,
    character && { src: WEB_ART[character], stand: STANDS[character] ?? MIDDLE },
  ];
  return figures.find((figure) => figure !== null && !lost.includes(figure.src)) ?? null;
}

/** Every frame leaves two thirds of its width open; the round reaches a little under its edge. */
const OPENING = 0.71;

/** In pixels: how wide the round of a character is, and in it how tall the character stands and how far it hangs. */
export function faceLook(
  character: WebArtName,
  size: number,
  framed: boolean,
): Readonly<{ round: number; tall: number; drop: number }> {
  const round = framed ? size * OPENING : size;
  const { tall, drop } = STANDS[character] ?? MIDDLE;
  return { round, tall: round * tall, drop: round * drop };
}

/** In pixels: a crest's height, and where on it the number of the level stands. */
export function crestLook(
  width: number,
): Readonly<{ height: number; middle: number; digits: number }> {
  const height = width / 0.9;
  return { height, middle: height * 0.548, digits: Math.max(14, width * 0.36) };
}
