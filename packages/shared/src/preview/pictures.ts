import { imageIdSchema } from "#src/images/images";

/** The names under which an answer gives an organizer's picture: its id alone, or a map's with its size. */
const HOLDERS: ReadonlySet<string> = new Set(["logo", "banner", "image"]);

const idOf = (value: unknown): string | undefined => {
  const id = typeof value === "object" && value !== null && "id" in value ? value.id : value;
  const read = imageIdSchema.safeParse(id);
  return read.success ? read.data : undefined;
};

/**
 * The pictures the phone will ask for, each once, in the order its answers name them. The dashboard brings their signed
 * addresses itself, because the phone may ask nobody.
 */
export function pictureIdsIn(answers: unknown): string[] {
  const found = new Set<string>();
  const look = (value: unknown): void => {
    if (typeof value !== "object" || value === null) return;
    for (const [name, held] of Object.entries(value)) {
      const id = HOLDERS.has(name) ? idOf(held) : undefined;
      if (id === undefined) look(held);
      else found.add(id);
    }
  };
  look(answers);
  return [...found];
}
