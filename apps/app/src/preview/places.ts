import type { PreviewPlace, PreviewScreen } from "@questify/shared";

/** Where each screen lies inside an event: Home is the event itself. */
const PATHS: Readonly<Record<PreviewScreen, string>> = {
  home: "",
  quests: "/quests",
  map: "/venue",
  rewards: "/rewards",
  ranking: "/ranking",
  info: "/info",
  agenda: "/agenda",
  page: "/page",
  sponsor: "/sponsor",
  profile: "/profile",
};

/** The screens that stand over the bar; the others open on top of it, with a way back. */
const WITH_THE_BAR: ReadonlySet<string> = new Set(["home", "quests", "map", "rewards", "profile"]);

/** The screen at an address of this event; `other` for one the dashboard has no name for. */
export function screenAt(eventId: string, pathname: string): PreviewScreen | "other" {
  const found = Object.entries(PATHS).find(([, path]) => pathname === `/event/${eventId}${path}`);
  return found === undefined ? "other" : (found[0] as PreviewScreen);
}

/** What the phone shows now. */
export type Shown = Readonly<{
  screen: PreviewScreen | "other";
  /** A page lies over the bar. */
  overBar: boolean;
  /** A sheet lies over the screen. */
  sheet: boolean;
  /** The quest the dashboard asked for last. */
  questId: string | undefined;
}>;

type Way = Readonly<{
  move: "navigate" | "dismissTo" | "push" | "replace";
  href: `/event/${string}`;
}>;

/** What of a screen is meant: the quest whose sheet is open, the sponsor whose page it is, or a map and a pin on it. */
function about({ questId, sponsorId, mapId, pinId }: PreviewPlace): string {
  const meant = { quest: questId, sponsor: sponsorId, map: mapId, pin: pinId };
  const given = Object.entries(meant).filter(([, id]) => id !== undefined);
  return given.length === 0 ? "" : `?${given.map(([name, id]) => `${name}=${id}`).join("&")}`;
}

/** The way to a place as a person would go there, with no pile of screens left behind it. */
function wayTo(eventId: string, overBar: boolean, place: PreviewPlace): Way {
  const { screen } = place;
  const href = `/event/${eventId}${PATHS[screen]}${about(place)}` as const;
  // Between two screens of the bar nothing is dismissed, and a router that is asked to does nothing at all.
  const ways = overBar
    ? ({ bar: "dismissTo", page: "replace" } as const)
    : ({ bar: "navigate", page: "push" } as const);
  return { move: WITH_THE_BAR.has(screen) ? ways.bar : ways.page, href };
}

/**
 * What the phone does to show a place. The dashboard asks with every edit, so what is on the screen already stays as it
 * is; a sheet that lies over it is closed first, for the edit would be under it.
 */
export function stepsTo(
  eventId: string,
  shown: Shown,
  place: PreviewPlace,
): Readonly<{ closeSheet: boolean; way: Way | undefined }> {
  const { screen, questId } = place;
  const here = screen === shown.screen;
  const questOpen = here && shown.sheet && questId !== undefined && questId === shown.questId;
  if (questOpen) return { closeSheet: false, way: undefined };
  const stays = here && questId === undefined;
  return {
    closeSheet: shown.sheet,
    way: stays ? undefined : wayTo(eventId, shown.overBar, place),
  };
}
