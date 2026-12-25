/** Where the way to a venue is shown: the maps app of the phone, or a page of maps in the browser. */
export type MapsOf = "ios" | "android" | "web";

export const mapsOf = (os: string): MapsOf => (os === "ios" || os === "android" ? os : "web");

/**
 * The link that opens maps at the venue's words, which are its address (Q-365). `geo:` is a link only a phone knows: a
 * browser does nothing with it, so there it is a page on the web.
 */
export function venueLink(venue: string, on: MapsOf): string {
  const words = encodeURIComponent(venue.trim().replace(/\s+/g, " "));
  if (on === "ios") return `https://maps.apple.com/?q=${words}`;
  if (on === "android") return `geo:0,0?q=${words}`;
  return `https://www.google.com/maps/search/?api=1&query=${words}`;
}
