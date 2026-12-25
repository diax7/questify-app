import { z } from "zod";

const bilingual = z.object({ ar: z.string(), en: z.string() });
const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/**
 * Where a played event's rank stands (FR-709): `live` until the event ends, `pending` until results are revealed,
 * then `final` with the rank or `unranked` (no place: zero points, the team, or not active at confirmation).
 */
export const RANK_STATES = ["live", "pending", "final", "unranked"] as const;
export type RankState = (typeof RANK_STATES)[number];

/** One of the caller's memberships: a passport stamp when `played`, a history row either way (owner only). */
export const ownEventSchema = z.object({
  eventId: z.uuid(),
  name: bilingual,
  date: localDate,
  startsAt: z.string().nullable(),
  endsAt: z.string().nullable(),
  timezone: z.string(),
  city: bilingual.nullable(),
  eventStatus: z.enum(["draft", "scheduled", "live", "ended", "archived"]),
  memberStatus: z.enum(["active", "left", "removed", "banned"]),
  score: z.number().int().nonnegative(),
  played: z.boolean(),
  rank: z.number().int().positive().nullable(),
  rankState: z.enum(RANK_STATES),
  /** Eligible for the public passport now: played, public, not a workplace event, ended or archived (ADR-276). */
  isPublic: z.boolean(),
  /** The event has a logo now, at `passportLogoPath(eventId)`; absent from an older server. */
  logo: z.boolean().optional(),
});
export type OwnEvent = z.infer<typeof ownEventSchema>;
/** The logo of an event in the caller's own passport: it still opens after the event ended or the player left it. */
export const passportLogoPath = (eventId: string): string => `/v1/me/passport/${eventId}/logo`;
export const ownEventsSchema = z.object({
  events: z.array(ownEventSchema),
  nextCursor: z.string().nullable(),
});

/** A stamp another player sees: no event id, score, status or count of hidden stamps. */
export const publicStampSchema = z.object({
  name: bilingual,
  date: localDate,
  city: bilingual.nullable(),
  rank: z.number().int().positive().nullable(),
  /**
   * The event's logo, at `stampLogoPath(logoId)`, while anybody may open the event's public card; null for any other
   * event and for one without a logo, absent from an older server.
   */
  logoId: z.uuid().nullable().optional(),
});
export type PublicStamp = z.infer<typeof publicStampSchema>;
/** The logo on a stamp another player sees: a public picture, for an app that is signed in or not. */
export const stampLogoPath = (logoId: string): string => `/v1/public/logos/${logoId}`;

/** The seeded city list the dashboard picks an event's city from (ADR-277). */
export const citySchema = z.object({ id: z.string().min(1).max(40), name: bilingual });
export type City = z.infer<typeof citySchema>;
export const citiesSchema = z.object({ cities: z.array(citySchema) });
