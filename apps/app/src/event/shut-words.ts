import type { Language, MessageKey } from "@questify/shared";
import type { ArtName } from "#src/art/registry.ts";
import { IDEA_ART } from "#src/art/meaning.ts";
import type { LineIcon } from "#src/components/Row.tsx";
import { whenText } from "#src/event/when.ts";
import type { Translate } from "#src/i18n/words.ts";

/** What a prize says beside its price: a word and its sign. */
export type PrizeState = Readonly<{
  label: string;
  tone: "good" | "calm";
  icon?: LineIcon;
  art?: ArtName;
}>;

type Sign = Readonly<{ word: MessageKey; icon?: LineIcon; art?: ArtName }>;

/** What stands in the way of a prize, by the names the shop and the server's Home give it (`goalShutOf`). */
const SHUT: Readonly<Record<string, Sign>> = {
  not_yet: { word: "shop.notYet", icon: "hourglass-outline" },
  ended: { word: "shop.ended" },
  limit: { word: "market.limit", icon: "checkmark" },
  desk_finished: { word: "shop.deskFinished" },
  community_locked: { word: "market.lock", art: IDEA_ART.locked },
  at_desk: { word: "market.desk", art: IDEA_ART.prizeDesk },
};

type Told = Readonly<{ t: Translate; language: Language; now: number; zone: string }>;

/** Why a prize cannot be had now, with the time it opens where that is known; null for a reason this version has no words for. */
export function shutWords(
  why: string,
  opensAt: string | null,
  { t, language, now, zone }: Told,
): PrizeState | null {
  const sign = Object.hasOwn(SHUT, why) ? SHUT[why] : undefined;
  if (sign === undefined) return null;
  const { word, ...look } = sign;
  const label =
    why === "not_yet" && opensAt !== null
      ? `${t("rewards.opensAt")} ${whenText(opensAt, now, zone, language)}`
      : t(word);
  return { ...look, label, tone: "calm" };
}
