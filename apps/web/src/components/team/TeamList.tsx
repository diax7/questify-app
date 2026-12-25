"use client";

import type { Language } from "@questify/shared";
import type { ReactNode } from "react";
import styles from "#src/components/team/team.module.css";
import type { TeamActs } from "#src/components/team/use-team-acts.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { dateIn } from "#src/lib/clock.ts";
import type { EventView } from "#src/lib/events.ts";
import { SAUDI_ZONE } from "#src/lib/saudi-time.ts";
import { scopeWords, type Invite, type Member, type Seat } from "#src/lib/team.ts";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";

/** Somebody's role, the events it opens (`scope`), and where they stand (`children`): the same columns in every row. */
function Access({
  language,
  role,
  scope,
  children,
}: Readonly<{ language: Language; role: Seat; scope: ReactNode; children: ReactNode }>) {
  const t = useTranslator(language);
  return (
    <span className={styles.access}>
      <span>{t(`staff.role.${role}`)}</span>
      {scope}
      {children}
    </span>
  );
}

/** The events an editor may open, which the owner changes by pressing them. */
function ScopeButton({
  language,
  email,
  words,
  open,
}: Readonly<{ language: Language; email: string; words: string; open: () => void }>) {
  const t = useTranslator(language);
  return (
    <span>
      <Button
        size="sm"
        className={styles.scope}
        title={words}
        aria-label={t("liveOps.rowAction", { action: words, name: email })}
        onClick={open}
      >
        <Icon name="calendar" />
        <span>{words}</span>
      </Button>
    </span>
  );
}

/** Asked by email and not accepted yet, and until when they can. */
function Waiting({ language, until }: Readonly<{ language: Language; until: string | null }>) {
  const t = useTranslator(language);
  const date = until === null ? null : dateIn(new Date(until), SAUDI_ZONE, language);
  return (
    <span className={styles.state}>
      <Badge tone="warning">{t("office.invited")}</Badge>
      {date === null ? null : <span>{t("office.expires", { date })}</span>}
    </span>
  );
}

type Words = Readonly<{
  language: Language;
  /** The events in words, as far as the reader may name them. */
  words: string;
}>;

/** Somebody who is on the team; `form` is where the owner chooses an editor's events. */
function MemberRow({
  language,
  words,
  member,
  me,
  form,
  menu,
}: Words &
  Readonly<{
    member: Member;
    me: boolean;
    form: Readonly<{ href: string; open: () => void }> | undefined;
    menu: ReturnType<TeamActs["memberItems"]>;
  }>) {
  const t = useTranslator(language);
  const { email, role } = member;
  const scope =
    form === undefined ? (
      <span>{words}</span>
    ) : (
      <ScopeButton language={language} email={email} words={words} open={form.open} />
    );
  return (
    <ListRow
      language={language}
      icon="user"
      title={email}
      href={form?.href}
      state={me ? <Badge>{t("ranking.you")}</Badge> : undefined}
      facts={[
        <Access key="access" language={language} role={role} scope={scope}>
          <span className={styles.settled}>{t("office.onTeam")}</span>
        </Access>,
      ]}
      menu={menu}
    />
  );
}

/** Everybody on the team, the owner first, and after them who was asked by email and has not accepted yet. */
export function TeamList({
  language,
  team: { members, invites, events },
  myEmail,
  acts: { memberItems, inviteItems },
  opens,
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
  /** The form of an editor's events, for the owner. */
  opens: (member: Member) => Readonly<{ href: string; open: () => void }> | undefined;
}>) {
  const t = useTranslator(language);
  const wordsOf = ({ eventScope }: Member | Invite) => scopeWords(eventScope, events, language, t);
  return (
    <List label={t("staff.members")}>
      {members.map((member) => (
        <MemberRow
          key={member.id}
          language={language}
          words={wordsOf(member)}
          member={member}
          me={member.email === myEmail}
          form={opens(member)}
          menu={memberItems(member)}
        />
      ))}
      {invites.map((invite) => (
        <ListRow
          key={invite.id}
          language={language}
          icon="mail"
          title={invite.email}
          facts={[
            <Access
              key="access"
              language={language}
              role={invite.role}
              scope={<span className={styles.proposed}>{wordsOf(invite)}</span>}
            >
              <Waiting language={language} until={invite.expiresAt} />
            </Access>,
          ]}
          menu={inviteItems(invite)}
        />
      ))}
    </List>
  );
}
