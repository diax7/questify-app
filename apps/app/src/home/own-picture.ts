import { publicPicturePath } from "@questify/shared";

/** Where an event's own picture is, wide enough for a phone, by what a list says of its `branding`; null without one. */
export function ownPicture(joinCode: string, branding: unknown): string | null {
  const says = typeof branding === "object" && branding !== null && "banner" in branding;
  return says && typeof branding.banner === "string"
    ? publicPicturePath(joinCode, "banner", "medium")
    : null;
}
