import { MAP_AMENITIES, type TeamMap, type TeamSponsor } from "@questify/shared";
import type { PlaceNames } from "#src/lib/agenda-lanes.ts";
import { pinNamed } from "#src/lib/map-pins.ts";
import { prizeDesk, sponsorNames } from "#src/lib/map-signs.ts";
import { pinnedQuestIds } from "#src/lib/maps.ts";
import { newPin, type PinTyped } from "#src/lib/pin-form.ts";

/** Something of the event that has no pin on any of its maps yet, and the pin it would get. */
export type Unplaced = Readonly<{
  key: string;
  pin: PinTyped;
  /** The sponsor whose booth it is. */
  sponsorId?: string;
}>;

/** What of an event can be somewhere. */
export type Event = Readonly<{
  maps: readonly TeamMap[];
  /** The ids of its quests, in the order players walk them. */
  quests: readonly string[];
  /** The stages and halls its sessions are in. */
  places: readonly PlaceNames[];
  sponsors: readonly TeamSponsor[];
  /** Prizes are handed over somewhere. */
  prizes: boolean;
}>;

const ANYWHERE = { x: 0, y: 0 };

/** The services can stand on a map as often as there are any of them. */
export const SERVICES: readonly Unplaced[] = MAP_AMENITIES.map((amenity) => ({
  key: `service ${amenity}`,
  pin: { ...newPin(ANYWHERE), kind: "amenity", amenity },
}));

/** A place of this name, and the pin for it. */
const placed = (kind: "section" | "booth", { ar, en }: PlaceNames): Unplaced => ({
  key: `place ${en ?? ""} ${ar ?? ""}`,
  pin: { ...newPin(ANYWHERE), kind, nameAr: ar ?? "", nameEn: en ?? "" },
});

/**
 * What has no pin yet: first the places everybody looks for (the stages of the agenda, the prize desk, the sponsors with a
 * booth), then the quests in their own order.
 */
export function unplacedOf({ maps, quests, places, sponsors, prizes }: Event): readonly Unplaced[] {
  const missing = (place: PlaceNames): boolean => pinNamed(maps, place) === undefined;
  const pinned = pinnedQuestIds(maps);
  const desk = prizeDesk();
  return [
    ...places.filter(missing).map((place) => placed("section", place)),
    ...(prizes && missing(desk) ? [placed("booth", desk)] : []),
    ...sponsors
      .filter((sponsor) => sponsor.booth !== null && missing(sponsorNames(sponsor)))
      .map((sponsor) => ({ ...placed("booth", sponsorNames(sponsor)), sponsorId: sponsor.id })),
    ...quests
      .filter((id) => !pinned.has(id))
      .map((id) => ({
        key: `quest ${id}`,
        pin: { ...newPin(ANYWHERE), kind: "quest" as const, questId: id },
      })),
  ];
}
