import type { Language, OrganizerAlertType } from "@questify/shared";
import { contactReturnEmail } from "#src/auth/email/contact-return-templates";
import {
  maskEmail,
  ownerEmailChangedNewEmail,
  ownerEmailChangedOldEmail,
  ownerEmailCodeEmail,
  ownerEmailHeldEmail,
  ownerEmailStartedEmail,
} from "#src/auth/email/email-change-templates";
import {
  formerOwnerRemovedEmail,
  ownerBecameEmail,
  ownerHandedOverEmail,
  ownerInvitedEmail,
  removedFromTeamEmail,
} from "#src/auth/email/owner-change-templates";
import { promoEmail } from "#src/auth/email/promo";
import type { LinkFor, MailContent } from "#src/auth/email/shell";
import {
  alreadyHaveAccountEmail,
  contactChangedEmail,
  contactCodeEmail,
  deletionCodeEmail,
  inviteEmail,
  newSignInAlertEmail,
  operatorInviteEmail,
  passwordChangedEmail,
  passwordResetEmail,
  reauthCodeEmail,
  signInCodeEmail,
  signUpCodeEmail,
  staffInviteEmail,
} from "#src/auth/email/templates";
import { organizerAlertEmail } from "#src/organizer-alerts/templates";
import { teamAlertDigest, type AlertLine } from "#src/team-alerts/templates";

/** The host every link of these emails is on, besides the public contact page. */
export const EMAIL_ORIGIN = "https://app.questify.test";
export const EMAIL_CODE = "042917";

const AT = new Date("2026-12-24T09:30:00Z");
const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
const TOKEN = "Zk3v9Qx1mT7bY5nR2cW8dL4sH6gJ0pFaUeKiOyEtXqA";
const ORGANIZER = "6f1d2b3c-4a5e-4f60-8a71-92b3c4d5e6f7";
const TARGET = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";

const at =
  (path: string): LinkFor =>
  (language) =>
    `${EMAIL_ORIGIN}/${language}/${path}#token=${TOKEN}`;

const ALERTS: readonly OrganizerAlertType[] = [
  "activated",
  "stock_low",
  "codes_low",
  "new_flags",
  "content_unpublished",
  "support_access",
  "size_limit",
];

/** The digest's three sorts of line: a late report, one still due, a disputed email change. */
const digestOf = (name: string): readonly AlertLine[] => [
  {
    kind: "urgent_report",
    targetKind: "quest",
    targetId: TARGET,
    reports: 3,
    reasons: ["hateful", "spam"],
    dueAt: "2026-12-24T08:55:00Z",
    event: { ar: name, en: name },
    organizer: name,
  },
  {
    kind: "urgent_report",
    targetKind: "username",
    targetId: ORGANIZER,
    reports: 1,
    reasons: ["sexual"],
    dueAt: "2026-12-24T14:30:00Z",
    event: null,
    organizer: null,
  },
  { kind: "email_change_dispute", organizerId: ORGANIZER, organizer: name },
];

/**
 * Every email the API can write, by name: 16 for accounts, 5 for an owner's email change, 5 for a change of owner, 7
 * organizer alerts, the team's digest and the promotional one. `name` stands wherever someone outside Questify wrote
 * the text; `lang` is the reader's language where the sender knows it.
 */
export function everyEmail(
  input: Readonly<{ name: string; email: string; lang?: Language }>,
): Readonly<Record<string, MailContent>> {
  const { name, email, lang } = input;
  const code = { code: EMAIL_CODE, expiresInMinutes: 10, lang };
  const masked = maskEmail(email);
  const ownerStep = {
    organizerName: name,
    at: AT,
    userAgent: CHROME,
    teamPage: (language: Language) => `${EMAIL_ORIGIN}/${language}/organizers/${ORGANIZER}/team`,
    lang,
  };
  return {
    signInCode: signInCodeEmail(code),
    reauthCode: reauthCodeEmail({ ...code, account: "player" }),
    staffReauthCode: reauthCodeEmail({ ...code, account: "staff" }),
    deletionCode: deletionCodeEmail(code),
    signUpCode: signUpCodeEmail(code),
    contactCode: contactCodeEmail(code),
    newSignIn: newSignInAlertEmail({ at: AT, userAgent: CHROME, lang }),
    passwordReset: passwordResetEmail({
      linkFor: at("reset-password"),
      expiresInMinutes: 30,
      lang,
    }),
    staffInvite: staffInviteEmail({
      token: TOKEN,
      dashboardOrigin: EMAIL_ORIGIN,
      expiresInHours: 24,
      lang,
    }),
    passwordChanged: passwordChangedEmail({ at: AT, dashboardOrigin: EMAIL_ORIGIN, lang }),
    alreadyHaveAccount: alreadyHaveAccountEmail({ dashboardOrigin: EMAIL_ORIGIN, lang }),
    teamInvite: inviteEmail({
      organizerName: name,
      role: "editor",
      linkFor: at("invite"),
      validForDays: 7,
      lang,
    }),
    contactChanged: contactChangedEmail({ channel: "phone", kind: "replaced", lang }),
    contactReturn: contactReturnEmail({ linkFor: at("account-back"), lang }),
    contactReturned: contactChangedEmail({ channel: "email", kind: "returned", lang }),
    operatorInvite: operatorInviteEmail({ linkFor: at("op"), validForDays: 7, lang }),
    ownerCode: ownerEmailCodeEmail({
      code: EMAIL_CODE,
      linkFor: at("email-change"),
      organizerName: name,
      expiresInMinutes: 60,
      lang,
    }),
    ownerStarted: ownerEmailStartedEmail({
      newMasked: masked,
      stopFor: at("email-change/stop"),
      lang,
    }),
    ownerHeld: ownerEmailHeldEmail({
      newMasked: masked,
      appliesAt: AT,
      stopFor: at("email-change/stop"),
      lang,
    }),
    ownerChangedNew: ownerEmailChangedNewEmail({ email, dashboardOrigin: EMAIL_ORIGIN, lang }),
    ownerChangedOld: ownerEmailChangedOldEmail({
      newMasked: masked,
      stopFor: at("email-change/stop"),
      lang,
    }),
    ownerInvited: ownerInvitedEmail({ ...ownerStep, invitedMasked: masked }),
    ownerHandedOver: ownerHandedOverEmail({ ...ownerStep, ownerMasked: masked }),
    ownerBecame: ownerBecameEmail(ownerStep),
    formerOwnerRemoved: formerOwnerRemovedEmail({ ...ownerStep, formerMasked: masked }),
    removedFromTeam: removedFromTeamEmail({ ...ownerStep, ownerMasked: masked }),
    ...Object.fromEntries(
      ALERTS.map((type) => [
        `alert_${type}`,
        organizerAlertEmail(type, {
          origin: EMAIL_ORIGIN,
          organizerId: ORGANIZER,
          eventId: type === "size_limit" ? null : TARGET,
        }),
      ]),
    ),
    teamDigest: teamAlertDigest(digestOf(name), { origin: EMAIL_ORIGIN, now: AT }),
    promo: promoEmail(
      {
        title: { ar: "عروض جديدة من كويستفاي", en: "New offers from Questify" },
        body: {
          ar: `لدينا عرض جديد لك في كويستفاي. ${name}\n\nلإيقاف رسائل العروض: {optOutUrl}`,
          en: `We have a new offer for you on Questify. ${name}\n\nTo stop offers: {optOutUrl}`,
        },
      },
      { optOutFor: at("opt-out"), lang },
    ),
  };
}
