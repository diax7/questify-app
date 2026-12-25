import type { Language } from "@questify/shared";
import { line, mail, type LinkFor, type MailContent } from "#src/auth/email/shell";
import type { Reader } from "#src/auth/email/templates";
import { minutesAr, riyadhTime } from "#src/auth/email/words";

/** "jane@example.com" as "j•••@e•••.com": enough to recognise, not enough to copy. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  const local = email.slice(0, Math.max(at, 0));
  const domain = email.slice(at + 1);
  const dot = domain.lastIndexOf(".");
  const host = dot > 0 ? domain.slice(0, dot) : domain;
  const tld = dot > 0 ? domain.slice(dot) : "";
  return `${local.slice(0, 1)}•••@${host.slice(0, 1)}•••${tld}`;
}

/** The code and link to the new address (T-701b). The link holds its secret in the fragment; the words never repeat it. */
export function ownerEmailCodeEmail(
  input: Reader &
    Readonly<{ code: string; linkFor: LinkFor; organizerName: string; expiresInMinutes: number }>,
): MailContent {
  const { code, linkFor, organizerName, expiresInMinutes } = input;
  return mail({
    lang: input.lang,
    code,
    ar: {
      subject: "تأكيد بريد الدخول الجديد",
      title: "رمز التأكيد",
      lines: [
        line`طلب دعم Questify تغيير بريد الدخول لحساب «${organizerName}» إلى هذا البريد.`,
        "افتح الصفحة واكتب هذا الرمز وكلمة المرور الحالية.",
      ],
      action: { label: "تأكيد البريد الجديد", url: linkFor("ar") },
      notes: [
        `الرمز صالح لمدة ${minutesAr(expiresInMinutes)}.`,
        "لا تشاركه مع أحد، ولن يطلبه منك فريق الدعم أبدًا.",
      ],
    },
    en: {
      subject: "Confirm your new Questify sign-in email",
      title: "Confirmation code",
      lines: [
        line`Questify support asked to change the sign-in email of the "${organizerName}" account to this address.`,
        "Open the page and type this code with your current password.",
      ],
      action: { label: "Confirm the new email", url: linkFor("en") },
      notes: [
        `The code is valid for ${expiresInMinutes} minutes.`,
        "Never share it. Questify support will never ask for it.",
      ],
    },
  });
}

const stopChange = (linkFor: LinkFor) =>
  ({
    ar: { label: "إيقاف التغيير", url: linkFor("ar") },
    en: { label: "Stop the change", url: linkFor("en") },
  }) as const;

/** To the old address as soon as a change starts, with the Stop link. */
export function ownerEmailStartedEmail(
  input: Reader & Readonly<{ newMasked: string; stopFor: LinkFor }>,
): MailContent {
  const stop = stopChange(input.stopFor);
  return mail({
    lang: input.lang,
    ar: {
      subject: "طلب تغيير بريد الدخول",
      lines: [
        line`بدأ دعم Questify تغيير بريد الدخول لحسابك إلى ${input.newMasked}.`,
        "إذا لم تطلب ذلك، أوقف التغيير ثم تواصل مع دعم Questify.",
      ],
      action: stop.ar,
    },
    en: {
      subject: "A change of your Questify sign-in email was started",
      lines: [
        line`Questify support started changing your sign-in email to ${input.newMasked}.`,
        "If you didn't ask for this, stop the change, then contact Questify support.",
      ],
      action: stop.en,
    },
  });
}

/** To the old address when the owner confirmed without the password: the change waits until `appliesAt`. */
export function ownerEmailHeldEmail(
  input: Reader & Readonly<{ newMasked: string; appliesAt: Date; stopFor: LinkFor }>,
): MailContent {
  const { newMasked, appliesAt } = input;
  const stop = stopChange(input.stopFor);
  return mail({
    lang: input.lang,
    ar: {
      subject: "سيتغيّر بريد الدخول بعد 24 ساعة",
      lines: [
        line`سيتغيّر بريد الدخول لحسابك إلى ${newMasked} في ${riyadhTime(appliesAt, "ar")} بتوقيت الرياض.`,
        "إذا لم تطلب ذلك، أوقف التغيير قبل هذا الموعد.",
      ],
      action: stop.ar,
    },
    en: {
      subject: "Your Questify sign-in email changes in 24 hours",
      lines: [
        line`Your sign-in email will change to ${newMasked} at ${riyadhTime(appliesAt, "en")}, Riyadh time.`,
        "If you didn't ask for this, stop the change before then.",
      ],
      action: stop.en,
    },
  });
}

/** To the new address once the change applied. */
export function ownerEmailChangedNewEmail(
  input: Reader & Readonly<{ email: string; dashboardOrigin: string }>,
): MailContent {
  const page = (language: Language, name: string) => `${input.dashboardOrigin}/${language}/${name}`;
  return mail({
    lang: input.lang,
    ar: {
      subject: "تغيّر بريد الدخول",
      lines: [line`أصبح بريد الدخول لحسابك: ${input.email}`, "سجّل الدخول به وبكلمة مرورك الحالية."],
      action: { label: "تسجيل الدخول", url: page("ar", "sign-in") },
      second: { label: "إعادة تعيين كلمة المرور", url: page("ar", "forgot-password") },
    },
    en: {
      subject: "Your Questify sign-in email was changed",
      lines: [
        line`Your Questify sign-in email is now ${input.email}.`,
        "Sign in with it and your current password.",
      ],
      action: { label: "Sign in", url: page("en", "sign-in") },
      second: { label: "Reset your password", url: page("en", "forgot-password") },
    },
  });
}

/** To the old address once the change applied: the account was signed out everywhere; Stop now alerts support. */
export function ownerEmailChangedOldEmail(
  input: Reader & Readonly<{ newMasked: string; stopFor: LinkFor }>,
): MailContent {
  const { newMasked, stopFor } = input;
  return mail({
    lang: input.lang,
    ar: {
      subject: "تغيّر بريد الدخول",
      lines: [
        line`تغيّر بريد الدخول لحسابك إلى ${newMasked}، وخرج الحساب من كل الأجهزة.`,
        "إذا لم تكن أنت، أبلغ دعم Questify خلال 7 أيام.",
      ],
      action: { label: "إبلاغ الدعم", url: stopFor("ar") },
    },
    en: {
      subject: "Your Questify sign-in email was changed",
      lines: [
        line`Your sign-in email was changed to ${newMasked} and you were signed out everywhere.`,
        "If this wasn't you, tell Questify support within 7 days.",
      ],
      action: { label: "Tell support", url: stopFor("en") },
    },
  });
}
