import type { MapAmenity, TeamSponsor } from "@questify/shared";
import { samePlace, type PlaceNames } from "#src/lib/agenda-lanes.ts";
import type { WebArtName } from "#src/lib/art-names.ts";
import { translatorFor } from "#src/lib/language.ts";
import { namesOf, type PinTyped } from "#src/lib/pin-form.ts";
import type { IconName } from "#src/ui/Icon.tsx";

/**
 * What stands for a pin on the organizer's map: the same sign the player's map has for it (`apps/app/src/places/spots.ts`),
 * so both see one place as one thing.
 */
export type Sign =
  | Readonly<{ kind: "quest" }>
  | Readonly<{ kind: "art"; art: WebArtName }>
  | Readonly<{ kind: "sponsor"; sponsor: TeamSponsor }>
  | Readonly<{ kind: "icon"; icon: IconName }>;

export const AMENITY_ART: Readonly<Record<MapAmenity, WebArtName>> = {
  prayer: "amenity-prayer",
  toilets: "amenity-toilets",
  food: "amenity-food",
  info: "amenity-info",
  first_aid: "amenity-first-aid",
};

/** The player's map knows the desk where prizes are handed over by this name of a place. */
export const prizeDesk = (): PlaceNames => ({
  ar: translatorFor("ar")("town.desk"),
  en: translatorFor("en")("town.desk"),
});

export const sponsorNames = ({ nameAr, nameEn }: TeamSponsor): PlaceNames => ({
  ar: nameAr,
  en: nameEn,
});

/** The sign of a pin; a place that is called like a sponsor has the sponsor's logo. */
export function signOf(pin: PinTyped, sponsors: readonly TeamSponsor[]): Sign {
  if (pin.kind === "quest") {
    return { kind: "quest" };
  }
  if (pin.kind === "amenity") {
    return { kind: "art", art: AMENITY_ART[pin.amenity] };
  }
  const names = namesOf(pin);
  if (samePlace(names, prizeDesk())) {
    return { kind: "art", art: "place-prizes" };
  }
  const sponsor = sponsors.find((one) => samePlace(names, sponsorNames(one)));
  return sponsor === undefined
    ? { kind: "icon", icon: pin.kind === "booth" ? "store" : "flag" }
    : { kind: "sponsor", sponsor };
}
