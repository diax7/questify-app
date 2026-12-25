"use client";

import type { Language } from "@questify/shared";
import type { ReactNode } from "react";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { isolate } from "#src/lib/language.ts";
import { inviteName, type InviteView, type OperatorView } from "#src/lib/operators.ts";
import { handleIn } from "#src/lib/players.ts";
import type { MenuItems } from "#src/ui/Menu.tsx";

/** What can be done with one line of the team; an editor is offered none of it. */
export type TeamActs = Readonly<{
  /** Shows the codes with these ids. */
  show: (ids: readonly string[]) => void;
  operatorItems: (operator: OperatorView) => MenuItems;
  inviteItems: (invite: InviteView) => MenuItems;
}>;

/**
 * What only the owner does to the team (FR-908): removing an operator, and cancelling a code or an invite nobody used.
 * Both take something away at once, so both ask first. `removed` hears what to say once somebody is out.
 */
export function useTeamActs({
  language,
  api,
  owner,
  show,
  removed,
}: Readonly<{
  language: Language;
  api: string;
  owner: boolean;
  show: (ids: readonly string[]) => void;
  removed: (says: string) => void;
}>): Readonly<{ acts: TeamActs; busy: boolean; dialog: ReactNode }> {
  const t = useTranslator(language);
  const { busy, send, change } = useChange(language, api);
  const { ask, dialog } = useConfirmation(language);
  const remove = (operator: OperatorView) => {
    const name = handleIn(operator.username, language);
    ask({
      title: t("operators.removeTitle", { name }),
      body: t("operators.removeBody"),
      facts: <p>{t("devices.removeNote")}</p>,
      confirmLabel: t("operators.remove"),
      tone: "danger",
      run: async () => {
        if ((await send({ method: "DELETE", path: `/operators/${operator.id}` })) !== null) {
          removed(t("liveOps.personRemoved", { name }));
        }
      },
    });
  };
  const cancel = (invite: InviteView) => {
    const email = invite.kind === "email";
    const name = isolate(inviteName(invite));
    ask({
      title: t(email ? "liveOps.cancelInviteTitle" : "liveOps.cancelCodeTitle", { name }),
      body: t(email ? "liveOps.cancelInviteBody" : "liveOps.cancelCodeBody"),
      confirmLabel: t(email ? "liveOps.cancelInvite" : "operators.revoke"),
      tone: "danger",
      run: () =>
        change(
          { method: "DELETE", path: `/operators/invites/${invite.id}` },
          t(email ? "liveOps.inviteCancelled" : "liveOps.codeCancelled"),
        ),
    });
  };
  return {
    busy,
    dialog,
    acts: {
      show,
      operatorItems: (operator) => [
        owner && {
          label: t("operators.remove"),
          icon: "trash",
          danger: true,
          select: () => remove(operator),
        },
      ],
      inviteItems: (invite) => [
        owner &&
          invite.status === "open" && {
            label: t(invite.kind === "email" ? "liveOps.cancelInvite" : "operators.revoke"),
            icon: "blocked",
            danger: true,
            select: () => cancel(invite),
          },
      ],
    },
  };
}
