import type { EventLayers, MessageKey } from "@questify/shared";
import { FEATURES, SWITCHES } from "#src/lib/event-switches.ts";
import type { IconName } from "#src/ui/Icon.tsx";

const ALL = { ...FEATURES, ...SWITCHES };

/** The sign of each feature that has a switch here. Cheers has its own on the Big screen page. */
const SIGNS = {
  shareQuests: "share",
  meetSomeone: "userPlus",
  miniGames: "compass",
  community: "flag",
  flashQuests: "clock",
  questRatings: "star",
  ranking: "award",
  rankingToday: "award",
  boosts: "bolt",
  shop: "gift",
  polls: "chart",
  maps: "map",
  agenda: "calendar",
  helpDesk: "help",
} as const satisfies Readonly<Partial<Record<keyof typeof ALL, IconName>>>;

export type FeatureName = keyof typeof SIGNS;

/** What a person needs to know before they press, behind the info button of the feature's name. */
const RULES: Readonly<Partial<Record<FeatureName, MessageKey>>> = {
  ranking: SWITCHES.ranking.info,
  rankingToday: SWITCHES.rankingToday.info,
  community: "events.community.offWarning",
};

/** What a feature holds beyond its switch: the page where that is set up, and what stands there. */
type Place = Readonly<{ path: string; says: MessageKey }>;

const PLACES: Readonly<Partial<Record<FeatureName, Place>>> = {
  community: { path: "/community", says: "studio.place.goals" },
  boosts: { path: "/boosts", says: "studio.place.schedule" },
  shop: { path: "/rewards", says: "nav.rewards" },
  polls: { path: "/quests", says: "quests.title" },
  maps: { path: "/maps", says: "maps.page.pins" },
  agenda: { path: "/sessions", says: "studio.place.sessions" },
};

/**
 * Where a feature with more to set than on and off leads to, also while it is off: everything can be prepared first but
 * double points, which the API refuses until they are on (`event_feature_off`).
 */
export const placeOf = (name: FeatureName, on: boolean): Place | undefined =>
  name === "boosts" && !on ? undefined : PLACES[name];

/** A feature's address in the API, its words, its sign and its rule. */
export const featureOf = (name: FeatureName) => ({
  path: ALL[name].path,
  title: ALL[name].title,
  label: ALL[name].label,
  icon: SIGNS[name],
  rule: RULES[name],
});

/** The Features page's lists: what players do, how they compete, and what stands in the app. */
export const FEATURE_GROUPS = {
  quests: {
    title: "quests.title",
    names: ["shareQuests", "meetSomeone", "miniGames", "community", "flashQuests", "questRatings"],
  },
  contest: { title: "studio.features.contest", names: ["ranking", "rankingToday", "boosts"] },
  pages: { title: "studio.features.pages", names: ["shop", "polls", "maps", "agenda", "helpDesk"] },
} as const satisfies Readonly<
  Record<string, Readonly<{ title: MessageKey; names: readonly FeatureName[] }>>
>;

/**
 * Whether a feature is on for the event; undefined when there is no switch for it: the platform keeps it from this
 * organizer (FR-1826), or Questify opens it per event (FR-1827).
 */
export function switchOf(layers: EventLayers, name: FeatureName): boolean | undefined {
  const row = layers.features.find(({ key }) => key === name);
  return row === undefined || row.addOn ? undefined : row.state === "on";
}

/**
 * What is asked before a feature is turned off: always for community goals, which end and do not come back, and for the
 * others while the event runs, because players lose them at once (FR-1031). Null when nothing is.
 */
export function offQuestion(name: FeatureName, live: boolean): readonly MessageKey[] | null {
  const ends = name === "community" ? (["events.community.offWarning"] as const) : [];
  const leaves = live ? (["events.switchOff.body"] as const) : [];
  const body = [...ends, ...leaves];
  return body.length === 0 ? null : body;
}
