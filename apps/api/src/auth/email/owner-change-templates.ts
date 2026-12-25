import { deviceName, type Language } from "@questify/shared";
import { line, mail, type Line, type LinkFor, type MailContent } from "#src/auth/email/shell";
import { contactPage, type Reader } from "#src/auth/email/templates";
import { riyadhTime } from "#src/auth/email/words";

/** What every email about a change of owner holds (ADR-859). Another person's address comes in masked. */
export type OwnerStep = Reader &
  Readonly<{
    organizerName: string;
    at: Date;
    /** The browser the step was taken from; the email names it and its system in words. */
    userAgent: string | null;
    teamPage: LinkFor;
  }>;

const when = ({ at, userAgent }: OwnerStep, language: Language): Line[] =>
  language === "ar"
    ? [
        line`الوقت: ${riyadhTime(at, "ar")} بتوقيت الرياض`,
        line`الجهاز: ${deviceName(userAgent, "ar")}`,
      ]
    : [
        line`Time: ${riyadhTime(at, "en")}, Riyadh time`,
        line`Device: ${deviceName(userAgent, "en")}`,
      ];

const teamButton = ({ teamPage }: OwnerStep) =>
  ({
    ar: { label: "فتح صفحة الفريق", url: teamPage("ar") },
    en: { label: "Open the team page", url: teamPage("en") },
  }) as const;

const contactLink = {
  ar: { label: "تواصل معنا", url: contactPage("ar") },
  en: { label: "Contact us", url: contactPage("en") },
} as const;

/** To the present owner when an owner invite goes out. */
export function ownerInvitedEmail(
  input: OwnerStep & Readonly<{ invitedMasked: string }>,
): MailContent {
  const { organizerName: name, invitedMasked } = input;
  const button = teamButton(input);
  return mail({
    lang: input.lang,
    ar: {
      subject: "دعوة مالك جديد لجهتك المنظِّمة",
      lines: [
        line`دُعي ${invitedMasked} ليصبح مالك «${name}».`,
        ...when(input, "ar"),
        "إذا لم تكن أنت، ألغِ الدعوة من صفحة الفريق وغيّر كلمة مرورك.",
      ],
      action: button.ar,
    },
    en: {
      subject: "A new owner was invited to your organizer",
      lines: [
        line`${invitedMasked} was invited to become the owner of "${name}".`,
        ...when(input, "en"),
        "If this wasn't you, cancel the invite on the team page and change your password.",
      ],
      action: button.en,
    },
  });
}

/** To the person who owned the organizer until now: they stay on the team as an editor. */
export function ownerHandedOverEmail(
  input: OwnerStep & Readonly<{ ownerMasked: string }>,
): MailContent {
  const { organizerName: name, ownerMasked } = input;
  const button = teamButton(input);
  return mail({
    lang: input.lang,
    ar: {
      subject: "انتقلت ملكية جهتك المنظِّمة",
      lines: [
        line`أصبح ${ownerMasked} مالك «${name}»، وبقيت في الفريق محررًا.`,
        ...when(input, "ar"),
        "إذا لم تتوقع ذلك، تواصل معنا فورًا.",
      ],
      action: button.ar,
      second: contactLink.ar,
    },
    en: {
      subject: "Your organizer has a new owner",
      lines: [
        line`${ownerMasked} is now the owner of "${name}". You stay on the team as an editor.`,
        ...when(input, "en"),
        "If you didn't expect this, contact us now.",
      ],
      action: button.en,
      second: contactLink.en,
    },
  });
}

/** To the new owner. */
export function ownerBecameEmail(input: OwnerStep): MailContent {
  const { organizerName: name } = input;
  const button = teamButton(input);
  return mail({
    lang: input.lang,
    ar: {
      subject: "أصبحت مالك جهة منظِّمة",
      lines: [
        line`أصبحت مالك «${name}» في Questify.`,
        ...when(input, "ar"),
        "إذا لم تكن أنت، غيّر كلمة مرورك وتواصل معنا فورًا.",
      ],
      action: button.ar,
      second: contactLink.ar,
    },
    en: {
      subject: "You now own an organizer on Questify",
      lines: [
        line`You are now the owner of "${name}" on Questify.`,
        ...when(input, "en"),
        "If this wasn't you, change your password and contact us now.",
      ],
      action: button.en,
      second: contactLink.en,
    },
  });
}

/** To the present owner once a former owner was removed. */
export function formerOwnerRemovedEmail(
  input: OwnerStep & Readonly<{ formerMasked: string }>,
): MailContent {
  const { organizerName: name, formerMasked } = input;
  const button = teamButton(input);
  return mail({
    lang: input.lang,
    ar: {
      subject: "إزالة المالك السابق من فريقك",
      lines: [
        line`أُزيل المالك السابق ${formerMasked} من فريق «${name}».`,
        ...when(input, "ar"),
        "إذا لم تكن أنت، غيّر كلمة مرورك فورًا.",
      ],
      action: button.ar,
    },
    en: {
      subject: "The former owner was removed from your team",
      lines: [
        line`The former owner, ${formerMasked}, was removed from the "${name}" team.`,
        ...when(input, "en"),
        "If this wasn't you, change your password now.",
      ],
      action: button.en,
    },
  });
}

/** To the former owner who was removed. The team page is closed to them, so the button leads to us. */
export function removedFromTeamEmail(
  input: OwnerStep & Readonly<{ ownerMasked: string }>,
): MailContent {
  const { organizerName: name, ownerMasked } = input;
  return mail({
    lang: input.lang,
    ar: {
      subject: "لم تعد في فريق جهتك المنظِّمة",
      lines: [
        line`أزالك المالك ${ownerMasked} من فريق «${name}».`,
        ...when(input, "ar"),
        "إذا لم تتوقع ذلك، تواصل معنا فورًا.",
      ],
      action: contactLink.ar,
    },
    en: {
      subject: "You are no longer on your organizer's team",
      lines: [
        line`The owner, ${ownerMasked}, removed you from the "${name}" team.`,
        ...when(input, "en"),
        "If you didn't expect this, contact us now.",
      ],
      action: contactLink.en,
    },
  });
}
