import type { ImagePurpose } from "#src/images/images";

/**
 * The sizes a picture may be asked for in beside its full one, a fixed list and never a number: `small` is a copy at most
 * 400 pixels wide, for a place of up to 200, and `medium` one at most 1,080 pixels wide, for a banner across a phone; only a
 * banner has a medium one. Every door gives the full picture where no copy of the size was made.
 */
export const IMAGE_SIZES = ["small", "medium"] as const;
export type ImageSize = (typeof IMAGE_SIZES)[number];

/** A picture's path in the size asked for; without one, the full picture's own path. */
const inSize = (path: string, size?: ImageSize): string =>
  size === undefined ? path : `${path}?size=${size}`;

/** The player's read of an image: a 302 to a short signed URL, so an image cache keys on this stable path. */
export const eventImagePath = (eventId: string, imageId: string, size?: ImageSize): string =>
  inSize(`/v1/events/${eventId}/images/${imageId}`, size);

/** The team's read of the same image, for the dashboard's previews. */
export const teamImagePath = (
  organizerId: string,
  eventId: string,
  imageId: string,
  size?: ImageSize,
): string => inSize(`/v1/organizers/${organizerId}/events/${eventId}/images/${imageId}`, size);

/** The upload door for an image of `purpose`. */
export const imageUploadPath = (
  organizerId: string,
  eventId: string,
  purpose: ImagePurpose,
): string => `/v1/organizers/${organizerId}/events/${eventId}/images?purpose=${purpose}`;

/** A picture of the public door: the event's own, a sponsor's logo or the picture of a listed reward. */
export type PublicPicture = "banner" | "logo" | `sponsor-${string}` | `prize-${string}`;

/** The one public picture door (ADR-854 point 6): the server finds the picture, no image id is ever sent. */
export const publicPicturePath = (
  joinCode: string,
  picture: PublicPicture,
  size?: ImageSize,
): string => inSize(`/v1/public/events/${joinCode}/images/${picture}`, size);
