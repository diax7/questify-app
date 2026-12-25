import type { MapBody, TeamMap } from "@questify/shared";
import type { Problems } from "#src/lib/form-problems.ts";
import { isRecord } from "#src/lib/is-record.ts";
import { mapIssueKey, readMaps } from "#src/lib/maps.ts";
import { errorCodeOf } from "#src/lib/sign-in-errors.ts";

/** One of an event's maps as it is typed: its name and its picture. */
export type MapTyped = Readonly<{ nameAr: string; nameEn: string; image: string | null }>;

export const NEW_MAP: MapTyped = { nameAr: "", nameEn: "", image: null };

export const mapTyped = ({ nameAr, nameEn, image }: TeamMap): MapTyped => ({
  nameAr: nameAr ?? "",
  nameEn: nameEn ?? "",
  image: image?.id ?? null,
});

const textOrNull = (text: string): string | null => (text.trim() === "" ? null : text.trim());

export const mapBody = ({ nameAr, nameEn, image }: MapTyped): MapBody => ({
  nameAr: textOrNull(nameAr),
  nameEn: textOrNull(nameEn),
  image,
});

export type MapField = "name" | "image";

export const mapNameless = ({ nameAr, nameEn }: MapTyped): boolean =>
  nameAr.trim() === "" && nameEn.trim() === "";

/** What the form finds by itself: a name in one language is enough. */
export const mapProblems = (typed: MapTyped): Problems<MapField> =>
  mapNameless(typed) ? { name: { says: "maps.issue.name" } } : {};

const NAMES: ReadonlySet<string> = new Set(["name", "nameAr", "nameEn"]);

/** What the server refused, under the field it is about; undefined for what is about none. */
export function refusedMap(body: unknown): Problems<MapField> | undefined {
  const details = isRecord(body) && isRecord(body["details"]) ? body["details"] : {};
  const issue = String(details["issue"]);
  switch (errorCodeOf(body)) {
    case "invalid_map":
      return NAMES.has(issue) ? { name: { says: mapIssueKey(issue) } } : undefined;
    case "image_unknown":
      return { image: { says: "design.pictureMissing" } };
    default:
      return undefined;
  }
}

/** The map in the answer to a change of it or of one of its pins. */
export const mapInAnswer = (body: unknown): TeamMap | undefined => readMaps({ maps: [body] })?.[0];
