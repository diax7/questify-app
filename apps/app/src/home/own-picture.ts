import { publicPicturePath } from "@questify/shared";

/** Where an event's own picture is, by what a list says of its `branding`; null for one without, which gets our cover. */
export function ownPicture(joinCode: string, branding: unknown): string | null {
  const says = typeof branding === "object" && branding !== null && "banner" in branding;
  return says && typeof branding.banner === "string" ? publicPicturePath(joinCode, "banner") : null;
}
