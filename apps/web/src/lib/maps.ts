import { teamMapListSchema, type Language, type MessageKey, type TeamMap } from "@questify/shared";

/** The event's maps in the answer that lists them; undefined for anything else. */
export const readMaps = (body: unknown): readonly TeamMap[] | undefined =>
  teamMapListSchema.safeParse(body).data?.maps;

/** The names of the stages, halls and stands that are on a map already. */
export const namedPlaces = (
  maps: readonly TeamMap[],
): readonly Readonly<{ ar: string | null; en: string | null }>[] =>
  maps.flatMap(({ pins }) =>
    pins
      .filter(({ kind }) => kind === "section" || kind === "booth")
      .map(({ nameAr, nameEn }) => ({ ar: nameAr, en: nameEn })),
  );

const ISSUE_KEYS: Readonly<Record<string, MessageKey>> = {
  name: "maps.issue.name",
  nameAr: "maps.issue.nameAr",
  nameEn: "maps.issue.nameEn",
  detailsAr: "maps.issue.detailsAr",
  detailsEn: "maps.issue.detailsEn",
  kind: "maps.issue.kind",
  amenity: "maps.issue.amenity",
  x: "maps.issue.place",
  y: "maps.issue.place",
  place: "maps.issue.place",
  questId: "maps.issue.questId",
  order: "maps.issue.order",
  pin: "maps.issue.pin",
};

/** The message for a field the API or the database named; an unknown one reads as the general refusal. */
export const mapIssueKey = (issue: string): MessageKey => ISSUE_KEYS[issue] ?? "maps.issue.map";

/** A map's name in the page's language, the other language's when it has only that one. */
export function mapName(map: TeamMap, language: Language): string {
  const [first, second] = language === "ar" ? [map.nameAr, map.nameEn] : [map.nameEn, map.nameAr];
  return first ?? second ?? "";
}

/** The maps' ids with one of them a place further on or back; the first and the last stay at their end. */
export function steppedOrder(ids: readonly string[], id: string, by: 1 | -1): readonly string[] {
  const to = Math.max(ids.indexOf(id) + by, 0);
  const rest = ids.filter((other) => other !== id);
  return [...rest.slice(0, to), id, ...rest.slice(to)];
}

/** The ids of the quests that already have a pin on any map: a quest has one pin in an event. */
export function pinnedQuestIds(maps: readonly TeamMap[]): ReadonlySet<string> {
  const ids = maps.flatMap((map) => map.pins.map((pin) => pin.questId));
  return new Set(ids.filter((id): id is string => id !== null));
}
