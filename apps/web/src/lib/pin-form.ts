import {
  amenityKey,
  type Language,
  type MapAmenity,
  type MapPinBody,
  type MapPinKind,
  type TeamMapPin,
} from "@questify/shared";
import type { PlaceNames } from "#src/lib/agenda-lanes.ts";
import type { Problems } from "#src/lib/form-problems.ts";
import { isRecord } from "#src/lib/is-record.ts";
import type { Translate } from "#src/lib/language.ts";
import type { Spot } from "#src/lib/map-board.ts";
import { mapIssueKey } from "#src/lib/maps.ts";
import { errorCodeOf } from "#src/lib/sign-in-errors.ts";

/** One pin of an event's map as it is typed. What its kind has no use for stays in the form and is not sent. */
export type PinTyped = Spot &
  Readonly<{
    kind: MapPinKind;
    amenity: MapAmenity;
    /** `""` while no quest is chosen. */
    questId: string;
    nameAr: string;
    nameEn: string;
    detailsAr: string;
    detailsEn: string;
  }>;

export const newPin = (at: Spot): PinTyped => ({
  kind: "booth",
  amenity: "prayer",
  questId: "",
  nameAr: "",
  nameEn: "",
  detailsAr: "",
  detailsEn: "",
  ...at,
});

const orEmpty = (text: string | null): string => text ?? "";

/** A saved pin as its form shows it. */
export const pinTyped = (pin: TeamMapPin): PinTyped => ({
  kind: pin.kind,
  amenity: pin.amenity ?? "prayer",
  questId: orEmpty(pin.questId),
  nameAr: orEmpty(pin.nameAr),
  nameEn: orEmpty(pin.nameEn),
  detailsAr: orEmpty(pin.detailsAr),
  detailsEn: orEmpty(pin.detailsEn),
  x: pin.x,
  y: pin.y,
});

const textOrNull = (text: string): string | null => (text.trim() === "" ? null : text.trim());

/** What is sent: only what a pin of this kind has. */
export function pinBody({ x, y, ...typed }: PinTyped): MapPinBody {
  if (typed.kind === "quest") {
    return { kind: "quest", questId: typed.questId === "" ? null : typed.questId, x, y };
  }
  return {
    kind: typed.kind,
    amenity: typed.kind === "amenity" ? typed.amenity : null,
    nameAr: textOrNull(typed.nameAr),
    nameEn: textOrNull(typed.nameEn),
    detailsAr: textOrNull(typed.detailsAr),
    detailsEn: textOrNull(typed.detailsEn),
    x,
    y,
  };
}

/** What the names of pins are made with. */
export type Naming = Readonly<{
  language: Language;
  t: Translate;
  /** The titles of the event's quests by their id. */
  quests: ReadonlyMap<string, string>;
}>;

/** What a pin is called: its quest, its own name, or what the service is. */
export function pinName(pin: PinTyped, { language, t, quests }: Naming): string {
  if (pin.kind === "quest") {
    return quests.get(pin.questId) ?? "";
  }
  const { ar, en } = namesOf(pin);
  const own = language === "ar" ? (ar ?? en) : (en ?? ar);
  return own ?? (pin.kind === "amenity" ? t(amenityKey(pin.amenity)) : "");
}

/** Its own name in both languages. */
export const namesOf = ({ nameAr, nameEn }: PinTyped): PlaceNames => ({
  ar: textOrNull(nameAr),
  en: textOrNull(nameEn),
});

export type PinField = "kind" | "amenity" | "quest" | "name" | "details" | "place";

export const pinNameless = ({ nameAr, nameEn }: PinTyped): boolean =>
  nameAr.trim() === "" && nameEn.trim() === "";

/** What the form finds by itself: a quest's pin needs its quest, and a place a name in one language. */
export function pinProblems(typed: PinTyped): Problems<PinField> {
  if (typed.kind === "quest") {
    return typed.questId === "" ? { quest: { says: "maps.issue.questId" } } : {};
  }
  return typed.kind !== "amenity" && pinNameless(typed)
    ? { name: { says: "maps.issue.name" } }
    : {};
}

const FIELDS: Readonly<Record<string, PinField>> = {
  kind: "kind",
  amenity: "amenity",
  questId: "quest",
  name: "name",
  nameAr: "name",
  nameEn: "name",
  detailsAr: "details",
  detailsEn: "details",
  place: "place",
  x: "place",
  y: "place",
};

/** What the server refused, under the field it is about; undefined for what is about none. */
export function refusedPin(body: unknown): Problems<PinField> | undefined {
  switch (errorCodeOf(body)) {
    case "invalid_map": {
      const details = isRecord(body) && isRecord(body["details"]) ? body["details"] : {};
      const issue = String(details["issue"]);
      const field = FIELDS[issue];
      return field === undefined ? undefined : { [field]: { says: mapIssueKey(issue) } };
    }
    case "map_quest_pinned":
      return { quest: { says: "error.mapQuestPinned" } };
    default:
      return undefined;
  }
}
