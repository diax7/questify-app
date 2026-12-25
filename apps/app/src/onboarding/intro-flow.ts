import type { IntroCardKey, MessageKey } from "@questify/shared";
import { STEPS, type Light } from "#src/event/town-light.ts";
import { introDue, type IntroState } from "#src/onboarding/intro-state.ts";

/**
 * Which intro this is: the first launch (a language step, then the cards), the cards again from Settings, or the cards
 * for a player who has just joined an event (FR-1801).
 */
export type IntroVariant =
  | Readonly<{ kind: "first" }>
  | Readonly<{ kind: "replay" }>
  | Readonly<{ kind: "joined"; eventId: string }>;

/** The four story cards (FR-1798): join an event, do quests, earn points and climb, win prizes and grow a profile. */
export const CARD_TITLES: Readonly<Record<IntroCardKey, MessageKey>> = {
  join: "onboarding.card1.title",
  quests: "onboarding.card2.title",
  points: "onboarding.card3.title",
  prizes: "onboarding.card4.title",
};

/**
 * The cards of a variant, in the order the platform chose (`order`, T-802b). Somebody who has just joined an event saw
 * its gate open a moment ago, so the card that shows how to join is left out for them.
 */
export const introCards = (
  variant: IntroVariant,
  order: readonly IntroCardKey[],
): readonly IntroCardKey[] =>
  variant.kind === "joined" ? order.filter((key) => key !== "join") : order;

/** The town before the story: the sun has gone, and no lantern is lit yet. */
const DUSK: Light = { lit: 0, night: 0.26 };
/** Night, with every lantern still dark. */
const NIGHTFALL: Light = { lit: 0, night: 0.84 };

/** The lanterns along the road. The first step of the town's light has two of them, every other one has one. */
const LANTERNS = STEPS + 1;

/**
 * The town while a card shows. Every card lights its share of the lanterns, and the last one always lights the rest, also
 * when the platform left out a card. A person who has just joined begins with the two they lit by joining.
 */
function storyLight(variant: IntroVariant, index: number, count: number): Light {
  const before = variant.kind === "joined" ? 2 : 0;
  const lanterns = before + Math.round(((LANTERNS - before) * (index + 1)) / count);
  return {
    lit: Math.max(1, lanterns - 1),
    night: NIGHTFALL.night + (1 - NIGHTFALL.night) * (lanterns / LANTERNS),
  };
}

/**
 * The town of the first minute: dusk while a person chooses a language, night as soon as the story begins, and with every
 * card (its place in the order; undefined before the first one) more of its lanterns.
 */
export function townOf(
  variant: IntroVariant,
  story: Readonly<{ begins: boolean; card: number | undefined; count: number }>,
): Light {
  if (story.card !== undefined) return storyLight(variant, story.card, story.count);
  return isDusk(variant, story.begins) ? DUSK : NIGHTFALL;
}

/** The light the town appears in: as last seen around the lantern of the splash screen, else at once at night. */
export const firstLight = (variant: IntroVariant): Light | undefined =>
  variant.kind === "first" ? undefined : NIGHTFALL;

/** Whether the first minute still stands in the light of the splash screen, before the night falls. */
export const isDusk = (variant: IntroVariant, begins: boolean): boolean =>
  variant.kind === "first" && !begins;

/**
 * Whether the town shows mirrored. The moon hangs at the right of the picture, where "Skip" stands in a language written
 * from the left. After a join nothing stands there, and the town is the one the event's own page shows next.
 */
export const isMirrored = (variant: IntroVariant, rtl: boolean): boolean =>
  !rtl && variant.kind !== "joined";

/**
 * Whether the moon shows. As the story begins, the button that holds it comes to the side a person reads from: a moon that
 * hangs there goes in.
 */
export const hasMoon = (variant: IntroVariant, begins: boolean, rtl: boolean): boolean =>
  !begins || isMirrored(variant, rtl) === rtl;

/** Whether the language choice comes first: on the first launch only, and not again after the restart it caused. */
export const hasLanguageStep = (variant: IntroVariant, languageDone: boolean): boolean =>
  variant.kind === "first" && !languageDone;

/**
 * Whether this phone has had its first minute (FR-1802): the address alone, as the way back of a browser leads to it, does
 * not tell it again.
 */
export const isTold = (variant: IntroVariant, state: IntroState): boolean =>
  variant.kind === "first" && !introDue(state);

/** How the intro ended: past it, or by one of the two ways to an event. */
export type Ending = "skip" | "scan" | "explore";

/** Where an ending leads: back where Settings was, or a screen that replaces the intro (and maybe one pushed over it). */
export type Destination = "back" | Readonly<{ replace: string; after?: string }>;

/** Where "Go to the event" leads after a join. */
export const eventRoute = (eventId: string): string => `/event/${eventId}?joined=1`;

/** The story that follows a join (FR-1801): it knows the event all of its cards lead into. */
export const storyRoute = (eventId: string): string =>
  `/intro?event=${encodeURIComponent(eventId)}`;

/**
 * Where each ending goes. Skip on the first launch opens Home (FR-1799); the scanner opens over Home so back never
 * leaves the app. A replay's Skip returns to Settings. After a join there is one way on, into that event (R14).
 */
export function destinationFor(variant: IntroVariant, ending: Ending): Destination {
  if (variant.kind === "joined") return { replace: eventRoute(variant.eventId) };
  if (ending === "explore") return { replace: "/explore" };
  if (ending === "scan") return { replace: "/home", after: "/join-scan" };
  return variant.kind === "replay" ? "back" : { replace: "/home" };
}

const EVENT_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** The route params of the intro screen, as the router hands them over. */
export type IntroParams = Readonly<{ replay?: string | undefined; event?: string | undefined }>;

/**
 * The variant a route asks for. An event id that is not a plain id gives the first-launch intro: the params only ever come
 * from the app's own screens, and anything else must not shape a route.
 */
export function variantFromParams({ replay, event }: IntroParams): IntroVariant {
  if (replay === "1") return { kind: "replay" };
  // A repeated query param reaches the screen as a list; only a plain string is read.
  return typeof event === "string" && EVENT_ID.test(event)
    ? { kind: "joined", eventId: event }
    : { kind: "first" };
}
