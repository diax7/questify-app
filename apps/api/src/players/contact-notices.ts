import { contactChangedEmail, contactPage } from "#src/auth/email/templates";
import { reasonOf, say, type Caller } from "#src/auth/sign-in";
import type { Lang, PlayerSignInDeps } from "#src/players/sign-in";
import type { Channel } from "#src/players/sign-in-limits";

/** What happened to an account's phone numbers and emails, as a notice about it says it: never the new value. */
export type ContactChange = Readonly<{
  channel: Channel;
  kind: "added" | "replaced" | "returned";
  lang: Lang;
}>;

/** The gateway a contact is told through: a stored phone number begins with its country's code. */
export const channelOf = (contact: string): Channel =>
  contact.startsWith("+") ? "phone" : "email";

/**
 * The notice SMS to an old or other number: it never names the new value. The way to us is the public contact page, as
 * in the email: it asks for no sign-in.
 */
export function contactNoticeSmsText(lang: Lang): string {
  return lang === "ar"
    ? `تغيّرت بيانات دخولك في كويستفاي. إن لم تكن أنت، تواصل معنا:\n${contactPage(lang)}`
    : `Your Questify sign-in details changed. If this was not you, contact us:\n${contactPage(lang)}`;
}

/** Sends one notice about a change of contact. It never throws: a failure is logged, without the address. */
export async function sendContactNotice(
  deps: Pick<PlayerSignInDeps, "keys" | "sms" | "email">,
  asker: Caller,
  to: string,
  change: ContactChange,
): Promise<void> {
  const channel = channelOf(to);
  try {
    if (channel === "email") {
      await deps.email.send({ to, ...contactChangedEmail(change) });
      say(deps, asker, "player.notice_sent", { channel });
      return;
    }
    // The SMS sender answers rather than throws: a refusal is a failure to see, an unknown outcome may still arrive.
    const result = await deps.sms.send({ to, text: contactNoticeSmsText(change.lang) });
    if (result.kind === "refused") {
      say(deps, asker, "player.notice_failed", { channel, reason: result.reason });
      return;
    }
    say(deps, asker, "player.notice_sent", {
      channel,
      outcome: result.kind === "sent" ? "sent" : `unknown_${result.reason}`,
    });
  } catch (error) {
    say(deps, asker, "player.notice_failed", { channel, reason: reasonOf(error) });
  }
}
