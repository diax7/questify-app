"use client";

import type { Language } from "@questify/shared";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useFreshChange } from "#src/components/organizer/use-fresh-change.tsx";
import { useHandOver } from "#src/components/team/use-hand-over.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { isolate } from "#src/lib/language.ts";
import type { Invite, Member } from "#src/lib/team.ts";
import type { MenuItems } from "#src/ui/Menu.tsx";

/**
 * What can be done with one line of the team, and with the reader's own seat. The owner removes, hands over and takes
 * back what was sent; an editor can only leave. Whatever takes something away asks first (FR-1031). `edit` opens
 * somebody's drawer, `done` hears what to say.
 */
export function useTeamActs({
  language,
  api,
  owner,
  edit,
  done,
}: Readonly<{
  language: Language;
  api: string;
  owner: boolean;
  edit: (id: string) => void;
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const { send } = useChange(language, api);
  // Who has owned the organizer is only removed after a fresh sign-in, so the server may ask for a code first.
  const { make, dialog: code } = useFreshChange(language, api);
  const { ask, dialog } = useConfirmation(language);
  const { handOver, dialogs } = useHandOver(language, api, done);
  const remove = ({ id, email }: Member) =>
    ask({
      title: t("staff.removeEditor.title", { email: isolate(email) }),
      body: t("staff.removeEditor.body", { email: isolate(email) }),
      confirmLabel: t("staff.remove"),
      tone: "danger",
      run: () =>
        make({ method: "DELETE", path: `/members/${id}` }, () => done(t("office.memberRemoved"))),
    });
  const cancel = ({ id, email }: Invite) =>
    ask({
      title: t("liveOps.cancelInviteTitle", { name: isolate(email) }),
      body: t("liveOps.cancelInviteBody"),
      confirmLabel: t("liveOps.cancelInvite"),
      tone: "danger",
      run: async () => {
        if ((await send({ method: "DELETE", path: `/invites/${id}` })) !== null) {
          done(t("liveOps.inviteCancelled"));
        }
      },
    });
  const leave = () =>
    ask({
      title: t("staff.leave.title"),
      body: t("staff.leave.body"),
      confirmLabel: t("staff.leave"),
      tone: "danger",
      run: async () => {
        if ((await send({ method: "DELETE", path: "/members/me" })) !== null) {
          window.location.assign(`/${language}`);
        }
      },
    });
  /** What is done with an editor beside choosing their events, which their row opens. */
  const editorItems = (member: Member): MenuItems => [
    { label: t("office.makeOwner"), icon: "office", select: () => handOver(member.email) },
    { label: t("staff.remove"), icon: "trash", danger: true, select: () => remove(member) },
  ];
  return {
    dialogs: (
      <>
        {dialog}
        {code}
        {dialogs}
      </>
    ),
    editorItems,
    memberItems: (member: Member): MenuItems => {
      if (!owner) {
        return [];
      }
      return member.role === "owner"
        ? [{ label: t("staff.transferTitle"), icon: "office", select: () => edit(member.id) }]
        : [
            { label: t("staff.scope"), icon: "calendar", select: () => edit(member.id) },
            ...editorItems(member),
          ];
    },
    inviteItems: (invite: Invite): MenuItems => [
      owner && {
        label: t("liveOps.cancelInvite"),
        icon: "blocked",
        danger: true,
        select: () => cancel(invite),
      },
    ],
    /** For the page's own menu: an organizer always has its owner, so only an editor leaves. */
    leaveItems: [
      { label: t("staff.leave"), icon: "signOut", danger: true, select: leave },
    ] satisfies MenuItems,
  };
}

export type TeamActs = ReturnType<typeof useTeamActs>;
