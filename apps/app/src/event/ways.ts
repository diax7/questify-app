import type { MessageKey } from "@questify/shared";
import { router } from "expo-router";
import type { Way } from "#src/event/moment.ts";

/** The word on the button that leads to each place. */
export const WAY_WORDS: Readonly<Record<Way, MessageKey>> = {
  quest: "town.start",
  quests: "nav.quests",
  agenda: "town.seeProgram",
  info: "town.aboutEvent",
  rewards: "nav.rewards",
  ranking: "nav.ranking",
  recap: "town.yourStory",
  history: "history.title",
};

/** The places that are tabs of the event; the others lie over them. */
const TABS: ReadonlySet<Way> = new Set(["quest", "quests", "rewards"]);

/** What a place can open on, as its address calls it: a quest on the trail, a prize in the shop. */
const NAMES: Readonly<Partial<Record<Way, string>>> = { quest: "quest", rewards: "reward" };

const placeOf = (way: Way, eventId: string, id?: string): `/event/${string}` => {
  const name = NAMES[way];
  const named = id === undefined || name === undefined ? "" : `?${name}=${id}`;
  return `/event/${eventId}/${way === "quest" ? "quests" : way}${named}`;
};

/** Opens a place of the event; `id` is the quest or the prize that stands open there. */
export function openWay(way: Way, eventId: string, id?: string): void {
  const place = placeOf(way, eventId, id);
  if (TABS.has(way)) router.navigate(place);
  else router.push(place);
}

/** The same from a page that lies over the tabs, such as the scanner or a game: that page is gone afterwards. */
export function leaveFor(way: Way, eventId: string, id?: string): void {
  const place = placeOf(way, eventId, id);
  if (TABS.has(way)) router.dismissTo(place);
  else router.replace(place);
}
