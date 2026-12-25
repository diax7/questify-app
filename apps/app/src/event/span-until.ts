import type { Language } from "@questify/shared";
import { spanText } from "#src/event/countdown.ts";
import type { Translate } from "#src/i18n/words.ts";

const MINUTE = 60_000;

/** How long it still is until a moment, for a sentence that needs a span: the last minute is said as one. */
export const spanUntil = (at: string, now: number, language: Language): string =>
  spanText(Math.max(MINUTE, Date.parse(at) - now), language) ?? "";

export const isPast = (at: string, now: number): boolean => Date.parse(at) <= now;

/** Until when something lasts, on what can stay open for longer than that. */
export const endText = (
  end: string,
  { t, language, now }: Readonly<{ t: Translate; language: Language; now: number }>,
): string =>
  isPast(end, now)
    ? t("town.ended")
    : t("eventHome.endsIn", { span: spanUntil(end, now, language) });
