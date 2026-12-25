import type { Language } from "@questify/shared";
import { notFound, redirect } from "next/navigation";
import { isLanguage } from "#src/lib/language.ts";
import { signInPath } from "#src/lib/return-path.ts";
import { askedAddress, currentStaff } from "#src/lib/session.ts";
import type { Me, Membership } from "#src/lib/staff-api.ts";

export type OrganizerPage =
  | Readonly<{ kind: "member"; language: Language; me: Me; membership: Membership }>
  | Readonly<{ kind: "unavailable"; language: Language }>
  /** A Questify admin whose support grant here ended (T-712): the frame says so and links back to the console. */
  | Readonly<{ kind: "support_ended"; language: Language; me: Me }>;

/**
 * The checks every organizer page starts with: a known language, a session (else the sign-in page, which leads back
 * to the page that was asked for), and a membership of this organizer (else "not found", as the API answers a non-member; a Questify admin is told their support access
 * ended instead). `unavailable` when the API could not say.
 */
export async function organizerPage(lang: string, organizerId: string): Promise<OrganizerPage> {
  if (!isLanguage(lang)) {
    notFound();
  }
  const staff = await currentStaff();
  if (staff.kind === "signed_out") {
    redirect(signInPath(lang, { ended: staff.ended, from: await askedAddress() }));
  }
  if (staff.kind === "unavailable") {
    return { kind: "unavailable", language: lang };
  }
  const { me } = staff;
  const membership = me.memberships.find((item) => item.organizerId === organizerId);
  if (membership === undefined) {
    if (me.isAdmin) {
      return { kind: "support_ended", language: lang, me };
    }
    notFound();
  }
  return { kind: "member", language: lang, me, membership };
}
