import { z } from "zod";
import { readEventTerms, type CurrencyIcon } from "#src/config/terms";
import { isAccentKey, type AccentKey } from "#src/design/accents";
import { inSize, type ImageSize } from "#src/images/images";

/**
 * What an event's public card carries for the event page and the join screen (ADR-854): `GET /v1/public/events/{joinCode}`
 * puts these parts beside the event's name and times. Every shape is open, and `readEventInvitation` reads each part on
 * its own: a part that is missing or damaged is left out, and never breaks the page.
 */
const names = z.object({ ar: z.string(), en: z.string() });

/** A prize of the final ranking: the places it goes to, first and last. */
export const publicPrizeSchema = z.object({
  rankFrom: z.number().int().positive(),
  rankTo: z.number().int().positive(),
  kind: z.string(),
  name: names,
});
export type PublicPrize = z.infer<typeof publicPrizeSchema>;

/** A reward of the event's shop. `image` says whether the picture door has its picture (`prize-{id}`). */
export const publicRewardSchema = z.object({
  id: z.string().min(1),
  name: names,
  price: z.number().int().positive(),
  section: z.string().nullable(),
  image: z.boolean(),
});
export type PublicReward = z.infer<typeof publicRewardSchema>;

/** A sponsor of the event. `logo` says whether the picture door has its logo (`sponsor-{id}`). */
export const publicSponsorSchema = z.object({
  id: z.string().min(1),
  name: names,
  tier: z.string(),
  logo: z.boolean(),
});
export type PublicSponsor = z.infer<typeof publicSponsorSchema>;

const organizerSchema = z.object({ name: z.string().min(1) });
const questTotalsSchema = z.object({
  count: z.number().int().nonnegative(),
  points: z.number().int().nonnegative(),
  /** The types of the public list, each once, in the order a player meets them; empty when the server sends none. */
  kinds: z.array(z.string()).catch([]),
});
/** `icon` is one of CURRENCY_ICONS, sent as plain text: a coin this build does not know is shown as the usual one. */
const publicCurrencySchema = z.object({ icon: z.string() });
/** `banner` is a short mark that changes with the banner, never its id; null for no banner. */
const publicBrandingSchema = z.object({
  accent: z.string().nullable(),
  banner: z.string().nullable(),
  logo: z.boolean(),
});

/** The parts as the server sends them. A private event sends no quest totals (null) and no rewards (an empty list). */
export const eventInvitationSchema = z.object({
  organizer: organizerSchema,
  prizes: z.array(publicPrizeSchema),
  rewards: z.array(publicRewardSchema),
  hasRules: z.boolean(),
  quests: questTotalsSchema.nullable(),
  sponsors: z.array(publicSponsorSchema),
  branding: publicBrandingSchema,
  currency: publicCurrencySchema.optional(),
});

/** The parts as a page shows them: none of them is ever missing, an absent one is empty. */
export type EventInvitation = Readonly<{
  organizer: Readonly<{ name: string }> | null;
  prizes: readonly PublicPrize[];
  rewards: readonly PublicReward[];
  hasRules: boolean;
  quests: Readonly<{ count: number; points: number; kinds: readonly string[] }> | null;
  sponsors: readonly PublicSponsor[];
  branding: Readonly<{ accent: AccentKey | null; banner: string | null; logo: boolean }>;
  currency: Readonly<{ icon: CurrencyIcon }>;
}>;

const partOf = <T>(schema: z.ZodType<T>, value: unknown): T | null => {
  const read = schema.safeParse(value);
  return read.success ? read.data : null;
};

/** The entries that read, so one damaged prize does not hide the others. */
const listOf = <T>(schema: z.ZodType<T>, value: unknown): T[] =>
  Array.isArray(value)
    ? value.flatMap((entry: unknown) => {
        const read = partOf(schema, entry);
        return read === null ? [] : [read];
      })
    : [];

/** Reads the invitation parts of the card's `event`; an older or changed server costs a part, never the page. */
export function readEventInvitation(event: unknown): EventInvitation {
  const parts: Readonly<Record<string, unknown>> =
    typeof event === "object" && event !== null ? { ...event } : {};
  const branding = partOf(publicBrandingSchema, parts["branding"]);
  return {
    organizer: partOf(organizerSchema, parts["organizer"]),
    prizes: listOf(publicPrizeSchema, parts["prizes"]),
    rewards: listOf(publicRewardSchema, parts["rewards"]),
    hasRules: parts["hasRules"] === true,
    quests: partOf(questTotalsSchema, parts["quests"]),
    sponsors: listOf(publicSponsorSchema, parts["sponsors"]),
    branding: {
      accent: isAccentKey(branding?.accent) ? branding.accent : null,
      banner: branding?.banner ?? null,
      logo: branding?.logo === true,
    },
    currency: { icon: readEventTerms({ currency: parts["currency"] }).currency.icon },
  };
}

/** A picture of the public door: the event's own, a sponsor's logo or the picture of a listed reward. */
export type PublicPicture = "banner" | "logo" | `sponsor-${string}` | `prize-${string}`;

/** The one public picture door (ADR-854 point 6): the server finds the picture, no image id is ever sent. */
export const publicPicturePath = (
  joinCode: string,
  picture: PublicPicture,
  size?: ImageSize,
): string => inSize(`/v1/public/events/${joinCode}/images/${picture}`, size);
