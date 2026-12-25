import { ANALYTICS_SCHEMAS, teamSponsorListSchema } from "@questify/shared";

/** How the answers of the event's analytics are read: undefined for one that is not what it should be. */
export const readActivity = (body: unknown) => ANALYTICS_SCHEMAS.activity.safeParse(body).data;
export const readParticipation = (body: unknown) =>
  ANALYTICS_SCHEMAS.participation.safeParse(body).data;
export const readQuestFigures = (body: unknown) => ANALYTICS_SCHEMAS.quests.safeParse(body).data;
export const readEconomy = (body: unknown) => ANALYTICS_SCHEMAS.economy.safeParse(body).data;
export const readSponsors = (body: unknown) => teamSponsorListSchema.safeParse(body).data?.sponsors;

/** Counts of whole hours need no newer answer than this; a page left open over the night shows the morning's. */
export const FIGURES_EVERY_MS = 5 * 60_000;
