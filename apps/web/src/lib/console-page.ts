import type { Language } from "@questify/shared";
import { notFound, redirect } from "next/navigation";
import { splitHostConfig } from "#src/lib/config.ts";
import { isLanguage } from "#src/lib/language.ts";
import { signInPath } from "#src/lib/return-path.ts";
import { askedAddress, currentStaff } from "#src/lib/session.ts";
import type { Me } from "#src/lib/staff-api.ts";

export type ConsolePage =
  | Readonly<{ kind: "admin"; language: Language; me: Me }>
  | Readonly<{ kind: "unavailable"; language: Language }>;

/**
 * The checks every console page starts with: a known language, a session (else the sign-in page, which leads back to
 * the page that was asked for), and a Questify platform admin (else "not found", as the API answers anyone else). Once
 * the console has its own host (T-810d) its pages are served only there, so anyone else signed in there is sent to the
 * public host's home, where their dashboard is (their session there is a dashboard one, which no console door takes).
 * The API checks again on every call.
 */
export async function consolePage(lang: string): Promise<ConsolePage> {
  if (!isLanguage(lang)) {
    notFound();
  }
  const staff = await currentStaff();
  if (staff.kind === "signed_out") {
    const asked = await askedAddress();
    // On the console's own host signing in leads to the console's home by itself.
    const home = splitHostConfig() !== undefined && asked === `/${lang}/console`;
    redirect(signInPath(lang, { ended: staff.ended, from: home ? null : asked }));
  }
  if (staff.kind === "unavailable") {
    return { kind: "unavailable", language: lang };
  }
  if (!staff.me.isAdmin) {
    const split = splitHostConfig();
    if (split !== undefined) {
      redirect(`${split.webOrigin}/${lang}`);
    }
    notFound();
  }
  return { kind: "admin", language: lang, me: staff.me };
}
