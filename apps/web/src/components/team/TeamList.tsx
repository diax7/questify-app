"use client";

import type { Language } from "@questify/shared";
import type { TeamActs } from "#src/components/team/use-team-acts.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { dayOf } from "#src/lib/console-organizers.ts";
import type { EventView } from "#src/lib/events.ts";
import { scopeWords, type Invite, type Member } from "#src/lib/team.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";

/** Everybody on the team, the owner first, and after them who was asked by email and has not accepted yet. */
export function TeamList({
  language,
  team: { members, invites, events },
  myEmail,
  acts: { memberItems, inviteItems },
  hrefOf,
}: Readonly<{
  language: Language;
  /** `events` as far as the reader may name them: an editor sees only their own. */
  team: Readonly<{
    members: readonly Member[];
    invites: readonly Invite[];
    events: readonly EventView[];
  }>;
  myEmail: string;
  acts: TeamActs;
  /** Where a row leads: an editor's events, for the owner. */
  hrefOf: (member: Member) => string | undefined;
}>) {
  const t = useTranslator(language);
  const factsOf = ({ role, eventScope }: Member | Invite): readonly string[] =>
    role === "owner" ? [] : [t("staff.role.editor"), scopeWords(eventScope, events, language, t)];
  return (
    <List label={t("staff.members")}>
      {members.map((member) => (
        <ListRow
          key={member.id}
          language={language}
          icon="user"
          title={member.email}
          href={hrefOf(member)}
          state={
            <>
              {member.role === "owner" ? <Badge tone="info">{t("staff.role.owner")}</Badge> : null}
              {member.email === myEmail ? <Badge>{t("ranking.you")}</Badge> : null}
            </>
          }
          facts={factsOf(member)}
          menu={memberItems(member)}
        />
      ))}
      {invites.map((invite) => (
        <ListRow
          key={invite.id}
          language={language}
          icon="mail"
          title={invite.email}
          state={<Badge tone="warning">{t("office.invited")}</Badge>}
          facts={[
            invite.role === "owner" && t("staff.role.owner"),
            ...factsOf(invite),
            invite.expiresAt !== null &&
              t("office.expires", { date: dayOf(invite.expiresAt, language) }),
          ]}
          menu={inviteItems(invite)}
        />
      ))}
    </List>
  );
}
