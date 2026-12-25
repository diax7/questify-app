import {
  publicPicturePath,
  type EventInvitation,
  type ImageSize,
  type PublicPrize,
  type PublicReward,
} from "@questify/shared";
import { rewardArt } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import { placeArt } from "#src/event/prize-art.ts";
import type { Bilingual } from "#src/i18n/text.ts";

/** One thing that can be won in an event, as somebody sees it before they join (FR-111). */
export type Win = Readonly<{
  key: string;
  name: Bilingual;
  /** Where the organizer's own picture can be read, small and whole; null without one. */
  picture: Readonly<{ small: string; whole: string }> | null;
  /** The picture we have for such a thing. */
  art: ArtName;
}>;

/** They stand in one row, also on the smallest phone. */
const SHOWN = 3;

const ofPlace = (prize: PublicPrize): Win => ({
  key: `rank-${prize.rankFrom}`,
  name: prize.name,
  picture: null,
  art: placeArt(prize),
});

const ofReward =
  (code: string) =>
  ({ id, name, section, image }: PublicReward): Win => {
    const pictureIn = (size?: ImageSize) => publicPicturePath(code, `prize-${id}`, size);
    return {
      key: id,
      name,
      picture: image ? { small: pictureIn("small"), whole: pictureIn() } : null,
      art: rewardArt({ name, kind: "item", section }),
    };
  };

/**
 * What makes a person want to come in: the first prize of the ranking, then the rewards the organizer shows a photo of,
 * then what is left, in the event's own order.
 */
export function winsOf(
  code: string,
  { prizes, rewards }: Pick<EventInvitation, "prizes" | "rewards">,
): readonly Win[] {
  const places = [...prizes].sort((one, other) => one.rankFrom - other.rankFrom).map(ofPlace);
  const things = rewards.map(ofReward(code));
  return [
    ...places.slice(0, 1),
    ...things.filter(({ picture }) => picture !== null),
    ...places.slice(1),
    ...things.filter(({ picture }) => picture === null),
  ].slice(0, SHOWN);
}
