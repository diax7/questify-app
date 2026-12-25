import { bothOf, type Sample } from "#src/preview/sample";
import { onOffer } from "#src/preview/shop";
import type { PreviewTeam } from "#src/preview/team";

/** As many rewards as the server puts on the card (`public_card_rewards`, migration 0211). */
const LISTED = 6;

/**
 * What there is to win, which the app shows before an event starts and reads from its public card
 * (`GET /v1/public/events/{code}`): this part of the card and no other. The organizer's own pictures of the rewards stand
 * behind a public address of the API, and the phone may ask for none, so they are drawn with Questify's.
 */
export function cardBody(
  { event, rankPrizes, rewards, shop }: PreviewTeam,
  sample: Sample,
  on: (feature: string) => boolean,
) {
  const listed = event.access !== "private" && shop !== null && on("shop");
  return {
    event: {
      prizes: rankPrizes.map(({ rankFrom, rankTo, kind, name }) => ({
        rankFrom,
        rankTo,
        kind,
        name: bothOf(name),
      })),
      rewards: (listed ? onOffer(rewards, shop, sample) : [])
        .slice(0, LISTED)
        .map(({ id, name, price, section }) => ({
          id,
          name: bothOf(name),
          price,
          section,
          image: false,
        })),
    },
  };
}
