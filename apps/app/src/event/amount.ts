import {
  CURRENCY_ICONS,
  formatNumber,
  termFor,
  type CurrencyIcon,
  type EventTerms,
  type Language,
  type MessageKey,
  type Word,
} from "@questify/shared";

type Translate = (key: MessageKey, params?: Readonly<Record<string, string | number>>) => string;

/** An icon this app version does not know shows the coin (F-282). */
export function knownIcon(icon: string): CurrencyIcon {
  return (CURRENCY_ICONS as readonly string[]).includes(icon) ? (icon as CurrencyIcon) : "coin";
}

/** An amount with the event's currency as its label: «جواهر: 120», "Gems: 120". `amount` is already formatted. */
export function amountLabel(
  t: Translate,
  terms: EventTerms,
  language: Language,
  amount: string,
): string {
  return t("quests.pointsShort", { currency: termFor(terms.currency, language), points: amount });
}

/** The same beside other words: "40 gems" ("1 gem"), «جواهر: 40» (R26). */
export function amountText(
  t: Translate,
  { currency }: Readonly<{ currency: Word }>,
  language: Language,
  amount: number,
): string {
  return t("market.balance", {
    amount: formatNumber(amount, language),
    currency: termFor(currency, language, amount),
  });
}

/** What a completion paid: «جواهر: ‎+10», "+10 gems" ("+1 gem"). */
export function completedText(
  t: Translate,
  terms: EventTerms,
  language: Language,
  points: number,
): string {
  return t("questsTab.completed", {
    currency: termFor(terms.currency, language, points),
    points: formatNumber(points, language),
  });
}

/**
 * A replay that pays nothing: the first answer was recorded and its points later removed, so the server answers the
 * same key with 0. It is not a success worth "+0", it is "already recorded".
 */
export const isRecordedAgain = (answer: Readonly<{ replayed: boolean; points: number }>): boolean =>
  answer.replayed && answer.points === 0;
