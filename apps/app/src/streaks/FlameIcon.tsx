import { Art } from "#src/art/Art.tsx";
import { IDEA_ART } from "#src/art/meaning.ts";

/** The flame of a day streak. Decorative: the lines beside it say the streak. */
export function FlameIcon({ size }: Readonly<{ size: number }>) {
  return <Art name={IDEA_ART.streak} size={size} />;
}
