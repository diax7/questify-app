import { mail, type LinkFor, type MailContent } from "#src/auth/email/shell";
import type { Reader } from "#src/auth/email/templates";
import type { Lang } from "#src/players/sign-in";

/** How long the way back to an account stays open, as `admin_contact_return_open` counts it (migration 0243). */
export const CONTACT_RETURN_HOURS = 24;

/**
 * To an earlier email of an account, once support has opened its way back (ADR-859). The link holds its secret in the
 * fragment; opening it changes nothing, the button on its page does.
 */
export function contactReturnEmail(input: Reader & Readonly<{ linkFor: LinkFor }>): MailContent {
  const { linkFor } = input;
  return mail({
    lang: input.lang,
    ar: {
      subject: "استرجاع حسابك في Questify",
      lines: [
        "طلبت من دعم Questify استرجاع حسابك.",
        "أكّد ذلك في الصفحة، فيعود هذا البريد إلى حسابك وتنتهي جلسات الدخول على كل الأجهزة.",
      ],
      action: { label: "استرجاع حسابي", url: linkFor("ar") },
      notes: [
        `الرابط صالح لمرة واحدة خلال ${CONTACT_RETURN_HOURS} ساعة.`,
        "إذا لم تطلب ذلك، تجاهل الرسالة ولن يتغيّر شيء.",
      ],
    },
    en: {
      subject: "Get your Questify account back",
      lines: [
        "You asked Questify support to get your account back.",
        "Confirm it on the page: this email goes back on your account, and every device is signed out.",
      ],
      action: { label: "Get my account back", url: linkFor("en") },
      notes: [
        `The link works once, within ${CONTACT_RETURN_HOURS} hours.`,
        "If you didn't ask for this, ignore this email and nothing changes.",
      ],
    },
  });
}

/** The same to an earlier phone number: the words first, the link on its own line, so a phone makes it a button. */
export function contactReturnSmsText(link: string, lang: Lang): string {
  return lang === "ar"
    ? `كويستفاي: لاسترجاع حسابك افتح هذا الرابط خلال ${CONTACT_RETURN_HOURS} ساعة. إن لم تطلبه فتجاهله.\n${link}`
    : `Questify: to get your account back, open this link within ${CONTACT_RETURN_HOURS} hours. If you did not ask for it, ignore it.\n${link}`;
}
