import type { Language } from "@questify/shared";
import { maskEmail } from "#src/auth/email/email-change-templates";
import {
  formerOwnerRemovedEmail,
  ownerBecameEmail,
  ownerHandedOverEmail,
  ownerInvitedEmail,
  removedFromTeamEmail,
  type OwnerStep,
} from "#src/auth/email/owner-change-templates";
import type { MailContent } from "#src/auth/email/shell";
import type { PasswordDeps } from "#src/auth/password-reset";
import { reasonOf, say, type Caller } from "#src/auth/sign-in";

/** A step in who owns an organizer, with the addresses of the people in it. */
export type OwnerChange =
  | Readonly<{ step: "invited"; owner: string; invited: string }>
  | Readonly<{ step: "handed_over"; former: string; owner: string }>
  | Readonly<{ step: "removed"; owner: string; former: string }>;

type Organizer = Readonly<{ id: string; name: string }>;
type Message = Readonly<{ to: string; content: MailContent }>;

/** Who hears of the step, and what. `lang` is the language of the person who took it, and leads in their email only. */
function messagesOf(
  change: OwnerChange,
  about: OwnerStep,
  lang: Language | undefined,
): readonly Message[] {
  const mine = { ...about, lang };
  switch (change.step) {
    case "invited":
      return [
        {
          to: change.owner,
          content: ownerInvitedEmail({ ...mine, invitedMasked: maskEmail(change.invited) }),
        },
      ];
    case "handed_over":
      return [
        {
          to: change.former,
          content: ownerHandedOverEmail({ ...about, ownerMasked: maskEmail(change.owner) }),
        },
        { to: change.owner, content: ownerBecameEmail(mine) },
      ];
    case "removed":
      return [
        {
          to: change.owner,
          content: formerOwnerRemovedEmail({ ...mine, formerMasked: maskEmail(change.former) }),
        },
        {
          to: change.former,
          content: removedFromTeamEmail({ ...about, ownerMasked: maskEmail(change.owner) }),
        },
      ];
  }
}

/**
 * Tells the people in a change of owner, after the step is saved and the answer has gone (ADR-859): the present owner of
 * an owner invite, the former and the new owner of a handover, the owner and the removed former owner of a removal. A
 * failed email is logged with the step only and undoes nothing. These emails take no unit of the daily mail cap, so a
 * spent cap never keeps a step quiet; the invites' own limits bound them.
 */
export function tellOwners(
  deps: Pick<PasswordDeps, "deferred" | "email" | "keys" | "dashboardOrigin">,
  organizer: Organizer,
  change: OwnerChange,
  caller: Caller,
): void {
  const about: OwnerStep = {
    organizerName: organizer.name,
    at: new Date(),
    userAgent: caller.userAgent,
    teamPage: (language: Language) =>
      `${deps.dashboardOrigin}/${language}/organizers/${organizer.id}/team`,
  };
  for (const { to, content } of messagesOf(change, about, caller.lang)) {
    deps.deferred.defer(async () => {
      try {
        await deps.email.send({ to, ...content });
      } catch (error) {
        say(deps, caller, "staff.owner_notice_failed", {
          step: change.step,
          reason: reasonOf(error),
        });
      }
    });
  }
}
