import type { MapPinKind, PreviewTeam, SizedImage, TeamMap, TeamMapPin } from "@questify/shared";
import type { PlaceNames } from "#src/lib/agenda-lanes.ts";
import type { MapTyped } from "#src/lib/map-form.ts";
import { pinBody, pinNameless, type PinTyped } from "#src/lib/pin-form.ts";
import { typedText } from "#src/lib/typed-preview.ts";

/**
 * The map somebody works on, as the live phone beside its form shows it: the maps are there, whatever hides them in the
 * event, because they are what is looked at (R29).
 */
const withMaps = (team: PreviewTeam, maps: readonly TeamMap[]): PreviewTeam => ({
  ...team,
  features: team.features.map((feature) =>
    feature.key === "maps" ? { ...feature, state: "on" } : feature,
  ),
  maps,
});

const NO_TEXTS = { nameAr: null, nameEn: null, detailsAr: null, detailsEn: null } as const;

/** What a body says, without what it leaves out. */
const given = <Body extends object>(body: Body) =>
  Object.fromEntries(Object.entries(body).filter(([, value]) => value !== undefined));

/** What a pin is called while it has no name: what it is. */
export type PinKindNames = Readonly<Record<MapPinKind, PlaceNames>>;

/** The pin as the server would give it back; a place without a name is called what it is until it has one. */
function writtenPin(id: string, typed: PinTyped, kinds: PinKindNames): TeamMapPin {
  const own = typed.kind === "quest" || typed.kind === "amenity" || !pinNameless(typed);
  const { ar, en } = kinds[typed.kind];
  const nothing = { amenity: null, questId: null, ...NO_TEXTS };
  return {
    ...nothing,
    ...given(pinBody(typed)),
    ...(own ? {} : { nameAr: ar, nameEn: en }),
    id,
    kind: typed.kind,
    x: typed.x,
    y: typed.y,
  };
}

/** The event with one pin as it is typed, on its map among the others. */
export function withPin(
  team: PreviewTeam,
  { maps, mapId, id }: Readonly<{ maps: readonly TeamMap[]; mapId: string; id: string }>,
  typed: PinTyped,
  kinds: PinKindNames,
): PreviewTeam {
  const pin = writtenPin(id, typed, kinds);
  return withMaps(
    team,
    maps.map((map) =>
      map.id === mapId
        ? { ...map, pins: [...map.pins.filter((other) => other.id !== id), pin] }
        : map,
    ),
  );
}

/** The event with one map as it is typed; a new one stands after the others, as it will. */
export function withMap(
  team: PreviewTeam,
  { maps, id, size }: Readonly<{ maps: readonly TeamMap[]; id: string; size: SizedImage | null }>,
  typed: MapTyped,
  nameless: PlaceNames,
): PreviewTeam {
  const { ar, en } = typedText(typed.nameAr, typed.nameEn);
  const named = ar !== null || en !== null;
  const saved = maps.find((map) => map.id === id);
  const own: TeamMap = {
    id,
    position: maps.length + 1,
    pins: [],
    ...saved,
    nameAr: named ? ar : nameless.ar,
    nameEn: named ? en : nameless.en,
    image: size,
  };
  return withMaps(
    team,
    saved === undefined ? [...maps, own] : maps.map((map) => (map.id === id ? own : map)),
  );
}
