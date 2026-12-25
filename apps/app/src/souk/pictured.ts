import { rewardArt } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import type { MyRedemption, ShopView } from "#src/event/shop-api.ts";
import type { Bilingual } from "#src/i18n/text.ts";
import type { Held } from "#src/souk/desk-tickets.ts";

/** What has a picture on the lane: a prize, or a ticket for one. */
export type Pictured = Readonly<{
  name: Bilingual;
  kind: string;
  /** The shelf it stands on, which decides its drawing. */
  section: string | null;
  /** Null when it has no photo, and undefined while nobody knows yet: then only the cloth is there. */
  image: string | null | undefined;
}>;

/** The drawing we have for such a thing, the same wherever the prize stands. */
export const drawingOf = ({ name, kind, section }: Omit<Pictured, "image">): ArtName =>
  rewardArt({ name: { ar: name.ar ?? "", en: name.en ?? "" }, kind, section });

/** The prize of a ticket. Which shelf it came from is only the shop's to say. */
export const picturedOf = (
  { rewardId, name, kind, image }: MyRedemption,
  { rewards }: Pick<ShopView, "rewards">,
): Pictured => ({
  name,
  kind,
  image,
  section: rewards.find(({ id }) => id === rewardId)?.section ?? null,
});

/**
 * The prize of what the desk holds, as its event's shop has it: undefined while that is asked, and null when it could not be
 * read.
 */
export function picturedAtDesk({ from, item }: Held, shop: ShopView | null | undefined): Pictured {
  const { id, eventId, name, kind } = item;
  const plain = { name, kind, section: null };
  if (!shop) return { ...plain, image: shop === undefined && eventId !== null ? undefined : null };
  const mine = shop.redemptions.find((one) => one.id === id);
  if (mine !== undefined) return picturedOf(mine, shop);
  const sold = from === "sale" ? shop.rewards.find((one) => one.id === item.rewardId) : undefined;
  return sold ?? { ...plain, image: null };
}
