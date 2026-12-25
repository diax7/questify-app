import { EMPTY_EQUIPMENT, EXPEDITION as c, type ProfileItem } from "@questify/shared";
import { IDEA_ART } from "#src/art/meaning.ts";
import { avatarLook } from "#src/components/avatar-look.ts";
import type { Drawn, PictureSouvenir } from "#src/story/picture.ts";
import type { Souvenir } from "#src/story/story-view.ts";

/** Of two things of a kind, the one somebody gave stands on the picture, with their name. */
function first(souvenirs: readonly Souvenir[], kind: ProfileItem["kind"]): Souvenir | undefined {
  const all = souvenirs.filter(({ item }) => item.kind === kind);
  return all.find(({ presentedBy }) => presentedBy !== null) ?? all[0];
}

/**
 * The one thing on the picture to post; the rest of the collection stays on its own page. It is a character in the frame
 * that was won with it, or alone where two sponsors would stand under one picture; else a frame, else a title.
 */
export function keepsakeOf(souvenirs: readonly Souvenir[]): readonly Souvenir[] {
  const [character, frame, title] = (["character", "frame", "title"] as const).map((kind) =>
    first(souvenirs, kind),
  );
  if (character === undefined) return [frame ?? title].filter((one) => one !== undefined);
  if (frame === undefined) return [character];
  const sponsors = new Set([character.presentedBy, frame.presentedBy].filter(Boolean));
  return sponsors.size > 1 ? [character] : [character, frame];
}

/** How large a round one is in the picture, in units, and a plate. */
const SIZE = 66;
const PLATE = { width: 168, height: 46 } as const;
/** The widest picture of a character, in heights of it; what stands out of the round is cut by its edge. */
const WIDEST = 1.5;

const around = (width: number, height = width) =>
  ({ x: -width / 2, y: -height / 2, width, height }) as const;

/** The ground a frame lies on that nobody wears: the night, with a lit lantern in it. */
export const EMPTY = { ground: "#12281C", edge: "#3E5A46", tall: 0.62 } as const;

/** A character in its round, and in its frame where it has one; a frame alone holds a lantern. */
function roundLook(
  character: ProfileItem | null,
  frame: ProfileItem | null,
): readonly Drawn[] | null {
  const look = avatarLook("", "", SIZE, { ...EMPTY_EQUIPMENT, character, frame });
  const { face, round, tall, drop } = look;
  const holds = face ?? (look.frame === null ? null : IDEA_ART.light);
  if (holds === null) return null;
  const high = face === null ? round * EMPTY.tall : tall;
  const box = around(high * WIDEST, high);
  const [color, edge] = face === null ? [EMPTY.ground, EMPTY.edge] : [c.ivory, c.rule];
  return [
    { kind: "plate", ...around(round), color, edge, radius: round / 2 },
    {
      kind: "art",
      art: holds,
      ...box,
      y: box.y + (face === null ? 0 : drop),
      within: { x: 0, y: 0, size: round },
    },
    ...(look.frame === null ? [] : [{ kind: "art", art: look.frame, ...around(SIZE) } as const]),
  ];
}

/** One of the two screws that hold a plate, this far from its middle. */
const screw = (x: number): Drawn => ({
  kind: "plate",
  x: x - 2.5,
  y: -2.5,
  width: 5,
  height: 5,
  color: "#7A4E1A",
  edge: "#7A4E1A",
  radius: 2.5,
});

/** A title on its plate of brass (`NamePlate`). */
const titleLook = (name: string): readonly Drawn[] => [
  {
    kind: "plate",
    ...around(PLATE.width, PLATE.height),
    color: "#D5A65C",
    edge: "#6B4317",
    radius: 9,
  },
  screw(-PLATE.width / 2 + 11),
  screw(PLATE.width / 2 - 11),
  {
    kind: "text",
    text: name,
    ...around(PLATE.width - 38, PLATE.height),
    font: "label",
    size: 16,
    line: 20,
    lines: 2,
    color: c.ink,
    stands: "middle",
  },
];

/** How it lies on the picture. One this version has no picture of shows Questify's own mark. */
export function pictured(kept: readonly Souvenir[]): PictureSouvenir | null {
  const [one] = kept;
  if (one === undefined) return null;
  const presentedBy = kept.find((souvenir) => souvenir.presentedBy !== null)?.presentedBy ?? null;
  if (one.item.kind === "title")
    return { look: titleLook(one.name), high: PLATE.height, presentedBy };
  const of = (kind: ProfileItem["kind"]) =>
    kept.find(({ item }) => item.kind === kind)?.item ?? null;
  const look = roundLook(of("character"), of("frame")) ?? [
    { kind: "art", art: IDEA_ART.questify, ...around(SIZE) },
  ];
  return { look, high: SIZE, presentedBy };
}
