import type { EventTerms } from "#src/config/terms";
import type { EventTexts } from "#src/config/texts";
import type { Branding } from "#src/design/accents";
import type { EventLayout } from "#src/layout/layout";
import type { TeamMap } from "#src/maps/maps";
import type { TeamSession } from "#src/sessions/sessions";
import type { TeamSponsor } from "#src/sponsors/sponsors";

/**
 * What an event's team holds, as the preview reads it: the dashboard's own answers with the unsaved draft laid over them.
 * Each type names the fields the preview uses and no other, so a secret beside them (a quest's code, a quiz's right answers,
 * the desk's notes) has no name here and cannot be copied by accident.
 */

/** Organizer text, of which one language is enough (FR-1008). */
export type PreviewText = Readonly<{ ar: string | null; en: string | null }>;

export type PreviewEvent = Readonly<{
  id: string;
  joinCode: string;
  name: PreviewText;
  kind: string;
  access: string;
  venue: PreviewText;
  venuePin: Readonly<{ lat: number; lng: number }> | null;
  timezone: string;
  startsAt: string;
  endsAt: string;
}>;

/** What the design center edits: everything the event's own configuration says about how it looks and speaks. */
export type PreviewLook = Readonly<{
  branding: Branding;
  terms: EventTerms;
  texts: EventTexts;
  layout: EventLayout;
}>;

export type PreviewQuest = Readonly<{
  id: string;
  type: string;
  title: PreviewText;
  description: PreviewText;
  points: number;
  repeatCap: number;
  opensAt: string | null;
  closesAt: string | null;
  visible: boolean;
  /** Holds the quest's secrets: what a player may read of it is taken by its name, in `quests.ts` and `plays.ts`. */
  config: Readonly<Record<string, unknown>>;
  /** A passport's steps in their order; no other type has any. */
  steps?: readonly Readonly<{ id: string; name: PreviewText }>[] | null | undefined;
  verification: readonly string[];
  place: Readonly<{ lat: number; lng: number; radiusM: number }> | null;
  flash?: boolean | undefined;
  paused?: boolean | undefined;
  skipped?: boolean | undefined;
  firstBonus?: Readonly<{ points: number; slots: number; left: number }> | null | undefined;
  /** Its organizer's four facts, each of which may be missing (`quests/facts.ts` reads them). */
  placeName?: PreviewText | null | undefined;
  minutes?: number | null | undefined;
  difficulty?: string | null | undefined;
  tip?: PreviewText | null | undefined;
}>;

export type PreviewCategory = Readonly<{
  id: string;
  name: PreviewText;
  orderMode: "any" | "in_order";
  opensAt: string | null;
  unlockAfter: string | null;
  completionBonus: number;
  refresh: "none" | "daily" | "weekly";
  hidden: boolean;
  quests: readonly PreviewQuest[];
}>;

export type PreviewReward = Readonly<{
  id: string;
  kind: string;
  name: PreviewText;
  description: PreviewText;
  price: number;
  stockLeft: number;
  perPlayerLimit: number | null;
  opensAt: string | null;
  closesAt: string | null;
  section: string | null;
  tags: Readonly<{ new: boolean; limited: boolean }>;
  image?: string | null | undefined;
}>;

export type PreviewShop = Readonly<{
  pickupMinutes: number;
  daysAfter: number;
  rules: PreviewText;
  spendLowersRank: boolean;
  reservation: boolean;
  handoverConfirm: string;
  desk: Readonly<{
    location: PreviewText;
    pin: Readonly<{ lat: number; lng: number }> | null;
    hours: readonly Readonly<{ opensAt: string; closesAt: string }>[] | null;
  }>;
}>;

/** A prize of the final ranking, and the places it goes to. */
export type PreviewRankPrize = Readonly<{
  rankFrom: number;
  rankTo: number;
  kind: string;
  name: PreviewText;
}>;

/** What the official rules say beside the event's prizes and its end: who runs the event, and what the team wrote itself. */
export type PreviewRules = Readonly<{ organizer: string; text: PreviewText }>;

/** The event's day streak, as its team set it. */
export type PreviewStreak = Readonly<{
  enabled: boolean;
  multiDay: boolean;
  bonusPoints: number | null;
}>;

/** What everybody in the event reaches together: how far, until when, and what each step on the way gives. */
export type PreviewGoal = Readonly<{
  id: string;
  title: PreviewText;
  measure: string;
  target: number;
  startsAt: string;
  endsAt: string;
  paidTo: string;
  /** From the first to the goal itself. */
  steps: readonly Readonly<{
    threshold: number;
    isGoal: boolean;
    reward: Readonly<{
      kind: string;
      points?: number | undefined;
      moment?: PreviewText | undefined;
      target?: Readonly<{ kind: string; id: string; name: PreviewText }> | undefined;
    }>;
  }>[];
}>;

/** A picture's signed address, as the team's own image door gave it. */
export type PreviewPicture = Readonly<{ url: string; expiresAt: string }>;

export type PreviewTeam = Readonly<{
  /** `GET /v1/config` and `GET /v1/translations`, which anyone may read, as they came. */
  config: unknown;
  translations: unknown;
  event: PreviewEvent;
  /** The event's features as its team meets them: one the platform keeps to itself is not in the list. */
  features: readonly Readonly<{ key: string; state: string }>[];
  look: PreviewLook;
  categories: readonly PreviewCategory[];
  rewards: readonly PreviewReward[];
  /** Null until it is read, or where the event has no shop. */
  shop: PreviewShop | null;
  /** Empty while the ranking gives no prizes. */
  rankPrizes: readonly PreviewRankPrize[];
  /** Missing until it is read: rules that cannot say who runs the event are not shown. */
  rules?: PreviewRules | undefined;
  streak: PreviewStreak | null;
  /** The community goal somebody writes; missing everywhere else. */
  goal?: PreviewGoal | undefined;
  sponsors: readonly TeamSponsor[];
  maps: readonly TeamMap[];
  sessions: readonly TeamSession[];
  /** By the picture's id, as far as they are known: null for one that cannot be had. */
  pictures: Readonly<Record<string, PreviewPicture | null>>;
}>;
