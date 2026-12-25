import { publicPicturePath } from "@questify/shared";
import { coverArt } from "#src/lib/covers.ts";
import type { CardEvent, Invitation } from "#src/lib/event-card.ts";
import { SHARED_COVERS } from "#src/lib/site-pictures.ts";

/** What a shared link needs to know of an event to have its picture. */
type Shared = Readonly<{
  event: Pick<CardEvent, "id" | "joinCode" | "name">;
  invitation: Readonly<{ branding: Pick<Invitation["branding"], "banner"> }>;
}>;

/**
 * The address of a shared link's picture (FR-116, R3): the event's own banner from the public picture door, or the drawn
 * cover it has without one. Both answer with the picture itself, to anyone. The address holds the banner's mark, so a
 * chat app that has kept the old banner fetches the new one.
 */
export function sharePictureOf({ event, invitation }: Shared): string {
  const { banner } = invitation.branding;
  return banner === null
    ? SHARED_COVERS[coverArt(event)]
    : `${publicPicturePath(event.joinCode, "banner")}?v=${encodeURIComponent(banner)}`;
}
