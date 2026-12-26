import {
  MESSAGES,
  formatNumber,
  type Language,
  type MemberMap,
  type MemberMapPin,
  type MemberMaps,
  type MemberSession,
  type MemberSponsor,
  type MessageKey,
} from "@questify/shared";
import { AMENITY_ART, IDEA_ART } from "#src/art/meaning.ts";
import { pictureKind } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import type { LineIcon } from "#src/components/Row.tsx";
import { isHere, pinName, type VenuePlace } from "#src/event/maps.ts";
import { isFree, nextStop } from "#src/event/next-stop.ts";
import type { Quest, QuestsView } from "#src/event/quests-api.ts";
import { narrowTo, type SponsorLookup } from "#src/event/sponsors.ts";
import { textIn, type Bilingual } from "#src/i18n/text.ts";
import { lookOf, stopOf, type Look, type Speech, type StopView } from "#src/trail/stop-state.ts";

/** A quest as the map shows it: the same words, points and state as on the trail. */
export type SpotQuest = Readonly<{
  id: string;
  /** What its pictures go by. */
  type: string;
  view: StopView;
  facts: Pick<Quest, "placeName" | "minutes"> | null;
  /** Something this player can do now. */
  free: boolean;
  /** It is over, and was not done. */
  ended: boolean;
}>;

/** What stands for a place that is no quest: a picture of the world, a sponsor's own logo, or a plain sign. */
export type Face = Readonly<{ art?: ArtName; icon?: LineIcon; sponsor?: MemberSponsor }>;

/** One pin of a map with everything that is known of it. */
export type Spot = Readonly<{
  id: string;
  kind: "quest" | "place" | "service";
  /** In thousandths of the picture. */
  x: number;
  y: number;
  name: string;
  details: string;
  /** The place of the player's last scan. */
  here: boolean;
  quest: SpotQuest | null;
  /** The next stop of the trail. */
  next: boolean;
  /** Where a quest says it is done, in words. */
  place: string;
  /** The next stop says it is here. */
  goal: boolean;
  face: Face;
  /** Prizes are handed over here. */
  desk: boolean;
}>;

/** What the words of a spot are made with. */
export type Told = Readonly<{
  t: (key: MessageKey) => string;
  language: Language;
  /** The event's quests, and what their words are made with; null until they have been read. */
  trail: Readonly<{ view: QuestsView; speech: Speech }> | null;
  /** The next stop as a map tells it (`nextPlaced`). */
  next: Quest | null;
  sponsors: readonly MemberSponsor[];
}>;

/** Two names of one place, as people type them. */
export const plain = (name: string): string => name.trim().replace(/\s+/g, " ").toLowerCase();

/** Whether two places have the same name in either language. */
export const sameName = (one: Bilingual | null, other: Bilingual | null): boolean =>
  one !== null &&
  other !== null &&
  (["ar", "en"] as const).some((language) => {
    const name = plain(one[language] ?? "");
    return name !== "" && name === plain(other[language] ?? "");
  });

const questsIn = (view: QuestsView): readonly Quest[] =>
  view.categories.flatMap((stage) => stage.quests);

/** What the map alone says of a quest, for one the list does not hold. */
const LOOKS: Readonly<Record<string, Look>> = { done: "done", open: "open" };

function toldByMap(quest: NonNullable<MemberMapPin["quest"]>, told: Told): SpotQuest {
  const look = LOOKS[quest.state] ?? "shut";
  const title = textIn(quest.title, told.language);
  const gives = look === "open" && quest.points > 0;
  const points = gives ? `\u2066+${formatNumber(quest.points, told.language)}\u2069` : null;
  const view = { look, lit: look === "done", title, points, mark: null, said: title };
  const ended = quest.state === "closed";
  return { id: quest.id, type: "", view, facts: null, free: look === "open", ended };
}

function questOf(pin: MemberMapPin, told: Told): SpotQuest | null {
  if (pin.quest === null) return null;
  const { trail } = told;
  const held =
    trail === null ? undefined : questsIn(trail.view).find(({ id }) => id === pin.quest?.id);
  if (trail === null || held === undefined) return toldByMap(pin.quest, told);
  return ownQuest(held, trail);
}

const ownQuest = (quest: Quest, { speech }: NonNullable<Told["trail"]>): SpotQuest => ({
  id: quest.id,
  type: pictureKind(quest),
  view: stopOf(quest, speech),
  facts: quest,
  free: isFree(quest),
  ended: quest.state === "closed",
});

const DESK: Bilingual = MESSAGES["town.desk"];

function faceOf(pin: MemberMapPin, desk: boolean, sponsors: readonly MemberSponsor[]): Face {
  if (pin.amenity !== null) return { art: AMENITY_ART[pin.amenity] };
  if (desk) return { art: IDEA_ART.prizeDesk };
  const sponsor = sponsors.find(({ name }) => sameName(name, pin.name));
  if (sponsor !== undefined) return { sponsor };
  return { icon: pin.kind === "booth" ? "storefront-outline" : "flag-outline" };
}

/** How a pin belongs to the next stop: it is its own, or that of the place it is at. */
function ofNext({ name }: MemberMapPin, quest: SpotQuest | null, { next }: Told) {
  if (next === null) return { next: false, goal: false };
  if (quest !== null) return { next: quest.id === next.id, goal: false };
  return { next: false, goal: sameName(name, next.placeName) };
}

const wordsOf = (text: Bilingual | null | undefined, language: Language): string =>
  text ? textIn(text, language).trim() : "";

function spotOf(pin: MemberMapPin, data: MemberMaps, told: Told): Spot {
  const quest = questOf(pin, told);
  const desk = quest === null && sameName(pin.name, DESK);
  return {
    id: pin.id,
    kind: quest !== null ? "quest" : pin.kind === "amenity" ? "service" : "place",
    x: pin.x,
    y: pin.y,
    name: quest?.view.title || pinName(pin, told.language, told.t),
    details: wordsOf(pin.details, told.language),
    here: isHere(data, pin),
    quest,
    ...ofNext(pin, quest, told),
    place: wordsOf(quest?.facts?.placeName, told.language),
    face: faceOf(pin, desk, told.sponsors),
    desk,
  };
}

const ORDER = { quest: 0, place: 1, service: 2 } as const;

/** What can be played comes first, the next stop before all; then what is with the team, locked, done, and over. */
function rankOf({ quest, next }: Spot): number {
  if (quest === null || next) return 0;
  if (quest.free) return 1;
  if (quest.ended) return 5;
  const { look } = quest.view;
  return look === "done" ? 4 : look === "open" || look === "waiting" ? 2 : 3;
}

/**
 * The pins of a map as people read them: the quests by what a player can do with them and in the order of the trail, then
 * the places, then the services.
 */
export function spotsOf(map: MemberMap, data: MemberMaps, told: Told): readonly Spot[] {
  const trail = told.trail === null ? [] : questsIn(told.trail.view).map(({ id }) => id);
  const turn = ({ quest }: Spot): number => {
    const at = quest === null ? 0 : trail.indexOf(quest.id);
    return at < 0 ? trail.length : at;
  };
  return map.pins
    .map((pin) => spotOf(pin, data, told))
    .sort(
      (one, other) =>
        ORDER[one.kind] - ORDER[other.kind] ||
        rankOf(one) - rankOf(other) ||
        turn(one) - turn(other),
    );
}

/** What stands on the map: not a quest that is over, unless the player was scanned there last. */
export const pinned = (spots: readonly Spot[]): readonly Spot[] =>
  spots.filter(({ quest, here }) => here || quest?.ended !== true);

/** The pin that is lifted when nobody has chosen one: where the player is. The next stop has its brass and its button. */
export const firstChoice = (spots: readonly Spot[]): Spot | undefined =>
  spots.find(({ here }) => here);

/**
 * The next stop as a map tells it: the one Home and the trail name when it is somewhere, else the first one that is and can
 * be played. Somewhere is a pin on one of the maps, or a place in words. Null when nothing is open for this player now, or
 * nothing has a place.
 */
export function nextPlaced(data: MemberMaps, view: QuestsView): Quest | null {
  const next = nextStop(view);
  if (next === null) return null;
  const placed = (quest: Quest) => quest.placeName !== null || mapWith(data, quest) !== undefined;
  if (placed(next)) return next;
  const { upNextId: _elsewhere, ...rest } = view;
  const categories = view.categories.map((stage) => ({
    ...stage,
    quests: stage.quests.filter((quest) => placed(quest) && lookOf(quest) === "open"),
  }));
  return nextStop({ ...rest, categories });
}

/** The map a quest has its pin on. */
export const mapWith = ({ maps }: MemberMaps, { id }: Pick<Quest, "id">): MemberMap | undefined =>
  maps.find(({ pins }) => pins.some(({ quest }) => quest?.id === id));

/** Where to walk for a quest: the place it names, else the map its pin is on. */
export const whereIs = (quest: Quest, data: MemberMaps, language: Language): string =>
  wordsOf(quest.placeName, language) || wordsOf(mapWith(data, quest)?.name, language);

/** The quests that say they are at a place of this name, in the order of the trail. */
export function questsAt(name: string, { trail, language }: Pick<Told, "trail" | "language">) {
  if (trail === null || name === "") return [];
  return questsIn(trail.view)
    .filter(
      ({ placeName }) => placeName !== null && plain(textIn(placeName, language)) === plain(name),
    )
    .map((quest) => ownQuest(quest, trail));
}

/**
 * The pin of a sponsor's booth: the one with the sponsor's name, else the only one whose name holds the booth's own, such
 * as "Booth A3" for A3. Null when no map tells.
 */
export function boothOn(
  { maps }: MemberMaps,
  { name, booth }: Pick<MemberSponsor, "name" | "booth">,
): VenuePlace | null {
  const pins = maps.flatMap((map) =>
    map.pins
      .filter(({ quest }) => quest === null)
      .map((pin) => ({ place: { map: map.id, pin: pin.id }, name: pin.name })),
  );
  const own = pins.find((pin) => sameName(pin.name, name));
  if (own !== undefined) return own.place;
  const word = plain(booth ?? "");
  if (word === "") return null;
  const holds = ({ name: said }: (typeof pins)[number]) =>
    [said?.ar, said?.en].some((one) => ` ${plain(one ?? "")} `.includes(` ${word} `));
  const [only, ...more] = pins.filter(holds);
  return only !== undefined && more.length === 0 ? only.place : null;
}

/** The quests a sponsor presents, by themselves or with their whole stage, in the order of the trail. */
export const questsOfSponsor = (
  sponsorId: string,
  lookup: SponsorLookup,
  trail: NonNullable<Told["trail"]>,
): readonly SpotQuest[] =>
  narrowTo(trail.view.categories, sponsorId, lookup)
    .flatMap(({ quests }) => quests)
    .map((quest) => ownQuest(quest, trail));

/** What is still to come at a place on the day of `now`, or runs there: its sessions that have not ended. */
export function sessionsAt(
  name: string,
  sessions: readonly MemberSession[],
  {
    now,
    language,
    dayOf,
  }: Readonly<{ now: number; language: Language; dayOf: (at: number) => string }>,
): readonly MemberSession[] {
  if (name === "") return [];
  return sessions.filter(
    ({ place, startsAt, endsAt }) =>
      place !== null &&
      plain(textIn(place, language)) === plain(name) &&
      Date.parse(endsAt) > now &&
      dayOf(Date.parse(startsAt)) === dayOf(now),
  );
}

/** The places quests say they are at, each once, in the order of the trail: what there is to show without any map. */
export function namedPlaces({
  trail,
  language,
}: Pick<Told, "trail" | "language">): readonly string[] {
  if (trail === null) return [];
  const names = new Map<string, string>();
  for (const { placeName } of questsIn(trail.view)) {
    const name = placeName === null ? "" : textIn(placeName, language).trim();
    if (name !== "" && !names.has(plain(name))) names.set(plain(name), name);
  }
  return [...names.values()];
}

/** How a quest stands, as far as a pin tells it: one that opens later is locked on the map as well. */
const standing = (state: string): string => (state === "done" || state === "open" ? state : "shut");

/** Whether the map and the list of quests tell different things of one quest: then the list is the older of the two. */
export function disagrees(maps: MemberMaps, view: QuestsView): boolean {
  const states = new Map(
    view.categories.flatMap(({ quests }) => quests.map(({ id, state }) => [id, state] as const)),
  );
  return maps.maps.some(({ pins }) =>
    pins.some(({ quest }) => {
      const state = quest === null ? undefined : states.get(quest.id);
      return state !== undefined && quest !== null && standing(state) !== standing(quest.state);
    }),
  );
}
