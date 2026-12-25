import type { Language, TeamMap, TeamMapPin, TeamSponsor } from "@questify/shared";
import { samePlace, type PlaceNames } from "#src/lib/agenda-lanes.ts";
import { findsText } from "#src/lib/find-text.ts";
import { signOf, type Sign } from "#src/lib/map-signs.ts";
import { namesOf, pinName, pinTyped, type Naming, type PinTyped } from "#src/lib/pin-form.ts";

/** A pin as its map draws it and as the list beside the map names it. */
export type DrawnPin = Readonly<{ id: string; pin: PinTyped; sign: Sign; name: string }>;

/** What the names and signs of pins are made with. */
export type Signing = Readonly<{ naming: Naming; sponsors: readonly TeamSponsor[] }>;

export const drawnPin = (id: string, pin: PinTyped, { naming, sponsors }: Signing): DrawnPin => ({
  id,
  pin,
  sign: signOf(pin, sponsors),
  name: pinName(pin, naming),
});

/** The keyboard goes through the pins in this order, and the list names them in it. */
const ORDER = ["quest", "section", "booth", "amenity"] as const;

export function drawnPins(pins: readonly TeamMapPin[], signing: Signing): readonly DrawnPin[] {
  const drawn = pins.map((pin) => drawnPin(pin.id, pinTyped(pin), signing));
  return ORDER.flatMap((kind) => drawn.filter(({ pin }) => pin.kind === kind));
}

/** What is said about its place, in the page's language or else in the only one it has. */
export const detailsOf = ({ detailsAr, detailsEn }: PinTyped, language: Language): string =>
  language === "ar" ? detailsAr || detailsEn : detailsEn || detailsAr;

/** The pins somebody looks for, by their name in either language or by what is said about their place. */
export const pinsFound = (pins: readonly DrawnPin[], query: string): readonly DrawnPin[] =>
  pins.filter(({ name, pin }) =>
    findsText(query, [name, pin.nameAr, pin.nameEn, pin.detailsAr, pin.detailsEn]),
  );

/** The pin of a place on any of the maps, by its name in either language; a quest's pin has no name of its own. */
export const pinNamed = (maps: readonly TeamMap[], place: PlaceNames): TeamMapPin | undefined =>
  maps
    .flatMap(({ pins }) => pins)
    .find((pin) => pin.kind !== "quest" && samePlace(namesOf(pinTyped(pin)), place));
