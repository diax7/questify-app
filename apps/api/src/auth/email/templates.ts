import { JOIN_LINK_HOST, deviceName, type Language } from "@questify/shared";
import { line, mail, type Half, type LinkFor, type MailContent } from "#src/auth/email/shell";
import { minutesAr, riyadhTime } from "#src/auth/email/words";

/** The reader's language, when the request told us: its half of the email comes first. */
export type Reader = Readonly<{ lang?: Language | undefined }>;
type CodeInput = Reader & Readonly<{ code: string; expiresInMinutes: number }>;

/** An email that is one code: what each language calls it, how long it works and what to do when nobody asked for it. */
function codeEmail(
  input: CodeInput,
  halves: Readonly<
    Record<Language, Readonly<{ subject: string; title: string; use?: string; unasked: string }>>
  >,
): MailContent {
  const works = {
    ar: `الرمز صالح لمدة ${minutesAr(input.expiresInMinutes)}.`,
    en: `It is valid for ${input.expiresInMinutes} minutes.`,
  };
  const half = (language: Language): Half => {
    const { subject, title, use, unasked } = halves[language];
    const notes = [...(use === undefined ? [] : [use]), works[language], unasked];
    return { subject, title, notes };
  };
  return mail({ lang: input.lang, code: input.code, ar: half("ar"), en: half("en") });
}

/** The sign-in code. */
export const signInCodeEmail = (input: CodeInput): MailContent =>
  codeEmail(input, {
    ar: {
      subject: "رمز Questify لتسجيل الدخول",
      title: "رمز دخولك",
      unasked: "إذا لم تحاول تسجيل الدخول، تجاهل هذه الرسالة ولا تشارك الرمز مع أحد.",
    },
    en: {
      subject: "Your Questify sign-in code",
      title: "Your sign-in code",
      unasked: "If you didn't try to sign in, ignore this email and never share the code.",
    },
  });

/** What a code that confirms a person is for: a player's other devices, or an important step in the dashboard. */
const REAUTH_USE = {
  player: {
    ar: "استخدمه لتسجيل الخروج من أجهزتك الأخرى.",
    en: "Use it to sign out of your other devices.",
  },
  staff: {
    ar: "يؤكد هويتك في لوحة التحكم قبل خطوة مهمة، مثل نقل الملكية أو إنهاء جلساتك الأخرى.",
    en: "It confirms it's you in the dashboard before an important step, such as changing the owner or ending your other sessions.",
  },
} as const;

/**
 * The code that confirms it is the account's owner before other sessions or devices are signed out (T-810c, ASVS
 * V7.5.2), or before an organizer changes owner (ADR-859): it says what it is for, by the kind of account.
 */
export const reauthCodeEmail = (
  input: CodeInput & Readonly<{ account: keyof typeof REAUTH_USE }>,
): MailContent =>
  codeEmail(input, {
    ar: {
      subject: "رمز Questify لتأكيد هويتك",
      title: "رمز تأكيد هويتك",
      use: REAUTH_USE[input.account].ar,
      unasked: "إذا لم تطلبه، تجاهل هذه الرسالة ولا تشارك الرمز مع أحد.",
    },
    en: {
      subject: "Your Questify code to confirm it is you",
      title: "Your code to confirm it is you",
      use: REAUTH_USE[input.account].en,
      unasked: "If you didn't ask for it, ignore this email and never share the code.",
    },
  });

/** The code that confirms an account deletion (T-217): it says what it is for, and that nothing happens without it. */
export const deletionCodeEmail = (input: CodeInput): MailContent =>
  codeEmail(input, {
    ar: {
      subject: "رمز Questify لحذف حسابك",
      title: "رمز حذف حسابك",
      unasked: "إذا لم تطلب حذف حسابك، تجاهل هذه الرسالة ولن يُحذف شيء.",
    },
    en: {
      subject: "Your Questify account deletion code",
      title: "Your account deletion code",
      unasked:
        "If you didn't ask to delete your account, ignore this email and nothing will be deleted.",
    },
  });

/** The organizer sign-up code (T-101). It carries nothing the person typed, so it cannot carry someone's message. */
export const signUpCodeEmail = (input: CodeInput): MailContent =>
  codeEmail(input, {
    ar: {
      subject: "رمز Questify لإنشاء حسابك",
      title: "رمز إنشاء حسابك",
      unasked: "إذا لم تحاول إنشاء حساب في Questify، تجاهل هذه الرسالة ولا تشارك الرمز مع أحد.",
    },
    en: {
      subject: "Your Questify sign-up code",
      title: "Your sign-up code",
      unasked:
        "If you didn't try to create a Questify account, ignore this email and never share the code.",
    },
  });

/** The code that adds or changes a player's email (T-108): it says what it is for, never "sign-in". */
export const contactCodeEmail = (input: CodeInput): MailContent =>
  codeEmail(input, {
    ar: {
      subject: "رمز Questify لإضافة بريدك",
      title: "رمز إضافة هذا البريد إلى حسابك في Questify",
      unasked: "إذا لم تطلبه، تجاهل هذه الرسالة ولا تشارك الرمز مع أحد.",
    },
    en: {
      subject: "Your code to add this email to Questify",
      title: "Your code to add this email to a Questify account",
      unasked: "If you didn't ask for it, ignore this email and never share the code.",
    },
  });

/** The alert sent when a platform admin opens a new session. It names the browser and the system, never what the browser sent. */
export function newSignInAlertEmail(
  input: Reader & Readonly<{ at: Date; userAgent: string | null }>,
): MailContent {
  const { at, userAgent } = input;
  // The device's name is our own words, not a value from outside: it reads in the direction of its sentence.
  return mail({
    lang: input.lang,
    ar: {
      subject: "تسجيل دخول جديد إلى حسابك",
      lines: [
        line`سجّلنا دخولًا جديدًا إلى حسابك في ${riyadhTime(at, "ar")} بتوقيت الرياض.`,
        `الجهاز: ${deviceName(userAgent, "ar")}`,
        "إذا لم تكن أنت، تواصل مع فريق Questify فورًا.",
      ],
    },
    en: {
      subject: "New sign-in to your Questify account",
      lines: [
        line`A new sign-in to your account happened at ${riyadhTime(at, "en")}, Riyadh time.`,
        `Device: ${deviceName(userAgent, "en")}`,
        "If this wasn't you, contact the Questify team immediately.",
      ],
    },
  });
}

/** The password reset link (T-020). The link holds the secret in its fragment; the words never repeat it. */
export function passwordResetEmail(
  input: Reader & Readonly<{ linkFor: LinkFor; expiresInMinutes: number }>,
): MailContent {
  const { linkFor, expiresInMinutes } = input;
  return mail({
    lang: input.lang,
    ar: {
      subject: "إعادة تعيين كلمة المرور",
      lines: ["وصلنا طلب لإعادة تعيين كلمة مرور حسابك في Questify."],
      action: { label: "اختيار كلمة مرور جديدة", url: linkFor("ar") },
      notes: [
        `يعمل الرابط مرة واحدة لمدة ${minutesAr(expiresInMinutes)}.`,
        "إذا لم تطلب ذلك، تجاهل هذه الرسالة، فكلمة مرورك لم تتغير.",
      ],
    },
    en: {
      subject: "Reset your Questify password",
      lines: ["We received a request to reset the password of your Questify account."],
      action: { label: "Choose a new password", url: linkFor("en") },
      notes: [
        `The link works once, for ${expiresInMinutes} minutes.`,
        "If you didn't ask for this, ignore this email. Your password hasn't changed.",
      ],
    },
  });
}

/** The first set-password link of an account the operator made (ADR-814). `expiresInHours` is 24: the Arabic singular fits it. */
export function staffInviteEmail(
  input: Reader & Readonly<{ token: string; dashboardOrigin: string; expiresInHours: number }>,
): MailContent {
  const page = (language: Language) =>
    `${input.dashboardOrigin}/${language}/reset-password#token=${input.token}`;
  return mail({
    lang: input.lang,
    ar: {
      subject: "حسابك في Questify: اختر كلمة المرور",
      lines: ["أنشأنا لك حسابًا في Questify."],
      action: { label: "اختيار كلمة المرور", url: page("ar") },
      notes: [
        `الرابط صالح لمدة ${input.expiresInHours} ساعة ولمرة واحدة. إذا انتهت مهلته، اختر «نسيت كلمة المرور؟» في صفحة تسجيل الدخول.`,
        "إذا لم تتوقع هذه الرسالة، تجاهلها.",
      ],
    },
    en: {
      subject: "Choose your Questify password",
      lines: ["A Questify account was created for you."],
      action: { label: "Choose your password", url: page("en") },
      notes: [
        `The link works once and lasts ${input.expiresInHours} hours. If it runs out, use "Forgot your password?" on the sign-in page.`,
        "If you didn't expect this email, ignore it.",
      ],
    },
  });
}

/** Sent after every password change or reset, so a person learns at once if it was not them. */
export function passwordChangedEmail(
  input: Reader & Readonly<{ at: Date; dashboardOrigin: string }>,
): MailContent {
  const page = (language: Language) => `${input.dashboardOrigin}/${language}/forgot-password`;
  return mail({
    lang: input.lang,
    ar: {
      subject: "تغيّرت كلمة المرور",
      lines: [
        line`تغيّرت كلمة مرور حسابك في Questify في ${riyadhTime(input.at, "ar")} بتوقيت الرياض.`,
        "إذا لم تغيّرها أنت، أعد تعيينها فورًا وتواصل مع فريق Questify.",
      ],
      action: { label: "إعادة تعيين كلمة المرور", url: page("ar") },
    },
    en: {
      subject: "Your Questify password was changed",
      lines: [
        line`The password of your Questify account was changed at ${riyadhTime(input.at, "en")}, Riyadh time.`,
        "If this wasn't you, reset it now and contact the Questify team.",
      ],
      action: { label: "Reset your password", url: page("en") },
    },
  });
}

/** Sent instead of a sign-up code when the email already has an account; it holds no code. */
export function alreadyHaveAccountEmail(
  input: Reader & Readonly<{ dashboardOrigin: string }>,
): MailContent {
  const page = (language: Language, name: string) => `${input.dashboardOrigin}/${language}/${name}`;
  return mail({
    lang: input.lang,
    ar: {
      subject: "حسابك في Questify موجود بالفعل",
      lines: [
        "طُلب إنشاء حساب جديد في Questify بهذا البريد، وله حساب لدينا من قبل.",
        "سجّل الدخول ثم أنشئ جهة منظِّمة جديدة من حسابك.",
      ],
      action: { label: "تسجيل الدخول", url: page("ar", "sign-in") },
      notes: ["إذا لم تطلب ذلك، تجاهل هذه الرسالة."],
      second: { label: "إعادة تعيين كلمة المرور", url: page("ar", "forgot-password") },
    },
    en: {
      subject: "You already have a Questify account",
      lines: [
        "Someone asked to create a new Questify account with this email, which already has one.",
        "Sign in, then create a new organizer from your account.",
      ],
      action: { label: "Sign in", url: page("en", "sign-in") },
      notes: ["If this wasn't you, ignore this email."],
      second: { label: "Reset your password", url: page("en", "forgot-password") },
    },
  });
}

/**
 * A team invite (T-101). The organizer's name is the only text an organizer wrote, and names that read as addresses
 * are refused when the organizer is created (organizers/naming.ts).
 */
export function inviteEmail(
  input: Reader &
    Readonly<{
      organizerName: string;
      role: "editor" | "owner";
      linkFor: LinkFor;
      validForDays: number;
    }>,
): MailContent {
  const { organizerName: name, linkFor, validForDays } = input;
  const owner = input.role === "owner";
  return mail({
    lang: input.lang,
    ar: {
      subject: owner ? "دعوة لتصبح مالك جهة منظِّمة" : "دعوة من Questify للانضمام إلى فريق",
      lines: [
        owner
          ? line`دُعيت لتصبح مالك «${name}» في Questify.`
          : line`دُعيت إلى فريق «${name}» في Questify محررًا للفعاليات.`,
      ],
      action: { label: "قبول الدعوة", url: linkFor("ar") },
      notes: [`الرابط صالح لمدة ${validForDays} أيام. إذا لم تتوقع هذه الدعوة، تجاهل الرسالة.`],
    },
    en: {
      subject: owner
        ? "Become an organizer's owner on Questify"
        : "You are invited to a Questify team",
      lines: [
        owner
          ? line`You are invited to become the owner of "${name}" on Questify.`
          : line`You are invited to join the "${name}" team on Questify as an editor.`,
      ],
      action: { label: "Accept the invite", url: linkFor("en") },
      notes: [
        `The link works for ${validForDays} days. If you didn't expect this invite, ignore this email.`,
      ],
    },
  });
}

/** Our public contact page, which asks for no account. */
export const contactPage = (language: Language): string =>
  `https://${JOIN_LINK_HOST}/${language}/contact`;

/**
 * Tells a player that a phone or email on their account was added, changed or given back (T-108, ADR-859): to the old
 * value and to the other one, so a change made from someone else's hands is seen. It never names the new value. The way
 * to us is the public contact page: whoever lost the account cannot open the app's Settings (CP28).
 */
export function contactChangedEmail(
  input: Reader & Readonly<{ channel: "phone" | "email"; kind: "added" | "replaced" | "returned" }>,
): MailContent {
  const [ar, en] = CHANGE_LINES[input.channel][input.kind];
  return mail({
    lang: input.lang,
    ar: {
      subject: "تغيّرت بيانات دخول حسابك",
      lines: [ar, "إذا كان هذا أنت، فلا داعي لأي إجراء. إن لم تكن أنت، تواصل معنا فورًا."],
      action: { label: "تواصل معنا", url: contactPage("ar") },
    },
    en: {
      subject: "Your Questify sign-in details changed",
      lines: [en, "If this was you, there is nothing to do. If it wasn't, contact us now."],
      action: { label: "Contact us", url: contactPage("en") },
    },
  });
}

const CHANGE_LINES = {
  phone: {
    added: [
      "أُضيف رقم جوال إلى حسابك في Questify.",
      "A phone number was added to your Questify account.",
    ],
    replaced: [
      "تغيّر رقم الجوال في حسابك في Questify.",
      "The phone number on your Questify account was changed.",
    ],
    returned: [
      "عاد رقم جوال سابق إلى حسابك في Questify، وانتهت جلسات الدخول على كل الأجهزة.",
      "An earlier phone number is back on your Questify account, and every device was signed out.",
    ],
  },
  email: {
    added: [
      "أُضيف بريد إلكتروني إلى حسابك في Questify.",
      "An email address was added to your Questify account.",
    ],
    replaced: [
      "تغيّر البريد الإلكتروني في حسابك في Questify.",
      "The email address on your Questify account was changed.",
    ],
    returned: [
      "عاد بريد إلكتروني سابق إلى حسابك في Questify، وانتهت جلسات الدخول على كل الأجهزة.",
      "An earlier email address is back on your Questify account, and every device was signed out.",
    ],
  },
} as const;

/**
 * An operator invite (T-204, email only). No organizer-written text: the app shows the event's name on the claim
 * screen, after sign-in, so this email carries nothing a stranger could dress up.
 */
export function operatorInviteEmail(
  input: Reader & Readonly<{ linkFor: LinkFor; validForDays: number }>,
): MailContent {
  const { linkFor, validForDays } = input;
  return mail({
    lang: input.lang,
    ar: {
      subject: "دعوة لتكون مشغّلًا في فعالية",
      lines: [
        "دُعيت لتعمل مشغّلًا في فعالية على Questify.",
        "افتح الدعوة على جوالك، وسجّل الدخول بهذا البريد نفسه.",
      ],
      action: { label: "فتح الدعوة", url: linkFor("ar") },
      notes: [
        `الرابط صالح لمدة ${validForDays} أيام، أو حتى نهاية الفعالية. إذا لم تتوقع هذه الدعوة، تجاهل الرسالة.`,
      ],
    },
    en: {
      subject: "You're invited to be an operator at an event on Questify",
      lines: [
        "You're invited to work as an operator at an event on Questify.",
        "Open the invite on your phone and sign in with this same email.",
      ],
      action: { label: "Open the invite", url: linkFor("en") },
      notes: [
        `The link works for ${validForDays} days, or until the event ends. If you didn't expect this invite, ignore this email.`,
      ],
    },
  });
}
