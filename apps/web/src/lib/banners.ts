import { publicPicturePath, teamImagePath, type ImageSize } from "@questify/shared";

/** A picture and its copies, for the browser to take the one that fits the place. */
export type Banner = Readonly<{ src: string; srcSet: string }>;

/** A banner at one of its doors: its two copies by their width, and the picture itself at its widest. */
const at = (door: (size?: ImageSize) => string): Banner => ({
  src: door(),
  srcSet: `${door("small")} 400w, ${door("medium")} 1080w, ${door()} 2048w`,
});

/** An event's banner for everybody. */
export const publicBanner = (joinCode: string): Banner =>
  at((size) => publicPicturePath(joinCode, "banner", size));

/** The same for its team, also before the event is open. */
export const teamBanner = (organizerId: string, eventId: string, imageId: string): Banner =>
  at((size) => teamImagePath(organizerId, eventId, imageId, size));
