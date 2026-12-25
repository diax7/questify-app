import type { City, ForYouEvent } from "@questify/shared";
import type { ListedEvent } from "#src/explore/public-events.ts";
import type { Bilingual } from "#src/i18n/text.ts";

/** An event as it hangs on the board of Explore. */
export type BoardEvent = ListedEvent & Readonly<{ city: Bilingual | null }>;

/** One part of the board: the player's own city, what suits them, and every other public event. */
export type BoardPart = Readonly<{
  kind: "city" | "suited" | "all";
  events: readonly BoardEvent[];
}>;

const sameCity = (one: Bilingual | null, city: City | null): boolean =>
  one !== null && city !== null && one.ar === city.name.ar && one.en === city.name.en;

/** A suggestion as the board shows it; only the public list says whether an event has its own picture. */
function suggested(
  { interests: _own, kind: _any, ...event }: ForYouEvent,
  listed: readonly ListedEvent[],
): BoardEvent {
  const same = listed.find(({ id }) => id === event.id);
  return { ...event, banner: same?.banner ?? null };
}

/**
 * The board of Explore (FR-833, PG-22): what is on in the player's own city first, then what else suits them (FR-734), then
 * the other public events. An event hangs on it once, and a part without any is left out.
 */
export function boardOf({
  listed,
  suited,
  city,
}: Readonly<{
  listed: readonly ListedEvent[];
  suited: readonly ForYouEvent[];
  city: City | null;
}>): readonly BoardPart[] {
  const own = suited.map((event) => suggested(event, listed));
  const taken = new Set(own.map(({ id }) => id));
  const parts: readonly BoardPart[] = [
    { kind: "city", events: own.filter((event) => sameCity(event.city, city)) },
    { kind: "suited", events: own.filter((event) => !sameCity(event.city, city)) },
    {
      kind: "all",
      events: listed.filter(({ id }) => !taken.has(id)).map((event) => ({ ...event, city: null })),
    },
  ];
  return parts.filter(({ events }) => events.length > 0);
}
