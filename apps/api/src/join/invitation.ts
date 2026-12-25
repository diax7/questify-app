import {
  eventInvitationSchema,
  isAccentKey,
  officialRules,
  readEventTerms,
  type CurrencyIcon,
} from "@questify/shared";
import type { PoolClient } from "pg";
import type { z } from "zod";
import { rulesDataOf } from "#src/results/results";

/** What the public card says beside the event's name and times (ADR-854): who runs it, what there is to win and to play. */
export type InvitationParts = z.output<typeof eventInvitationSchema> &
  Readonly<{ currency: Readonly<{ icon: CurrencyIcon }> }>;

type Json = Readonly<Record<string, unknown>>;

/** `public_event_card` (migration 0245): the rules' data as `rules_of` gives it, the other parts as they are sent. */
export type CardJson = Readonly<{
  rules: Json;
  quests: InvitationParts["quests"];
  rewards: InvitationParts["rewards"];
  sponsors: InvitationParts["sponsors"];
  branding: Readonly<{ accent: unknown; banner: string | null; logo: boolean }>;
  /** The coin as the organizer saved it; null for none. */
  currency: Readonly<{ icon: unknown }>;
}>;

/** A name in both languages: one that is written in one language only stands for the other too. */
const namesOf = (ar: unknown, en: unknown): { ar: string; en: string } => ({
  ar: String(ar ?? en),
  en: String(en ?? ar),
});

/** The card's parts from the database's answer: the prizes and the organizer come from the data of the rules page. */
export function invitationOf(card: CardJson): InvitationParts {
  const prizes = (card.rules["prizes"] ?? []) as readonly Json[];
  const { accent, banner, logo } = card.branding;
  return {
    organizer: { name: String(card.rules["organizer"]) },
    prizes: prizes.map((prize) => ({
      rankFrom: Number(prize["rankFrom"]),
      rankTo: Number(prize["rankTo"]),
      kind: String(prize["kind"]),
      name: namesOf(prize["nameAr"], prize["nameEn"]),
    })),
    rewards: card.rewards,
    hasRules: officialRules(rulesDataOf(card.rules)) !== null,
    quests: card.quests,
    sponsors: card.sponsors,
    branding: { accent: isAccentKey(accent) ? accent : null, banner, logo },
    currency: { icon: readEventTerms({ currency: card.currency }).currency.icon },
  };
}

/** The parts of the event a code names, or null when it names none that anyone may see. */
export async function readInvitation(
  client: PoolClient,
  code: string,
): Promise<InvitationParts | null> {
  const { rows } = await client.query<{ card: CardJson | null }>(
    "SELECT public_event_card($1) AS card",
    [code],
  );
  const card = rows[0]?.card ?? null;
  return card === null ? null : invitationOf(card);
}
