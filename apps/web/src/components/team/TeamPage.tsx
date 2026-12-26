"use client";

import type { Language } from "@questify/shared";
import { useAnswered } from "#src/components/inbox/use-answered.ts";
import { useDropDeadLink, useOpened } from "#src/components/inbox/use-opened.ts";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { AccessDrawer } from "#src/components/team/AccessDrawer.tsx";
import { Alerts } from "#src/components/team/Alerts.tsx";
import { InviteDrawer } from "#src/components/team/InviteDrawer.tsx";
import { OwnerDrawer } from "#src/components/team/OwnerDrawer.tsx";
import { TeamList } from "#src/components/team/TeamList.tsx";
import { useTeamActs } from "#src/components/team/use-team-acts.tsx";
import { useTeam } from "#src/components/team/use-team.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { Member, Seat } from "#src/lib/team.ts";
import { useKeptFocus } from "#src/lib/use-kept-focus.ts";
import { useAddress, useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { Tabs } from "#src/ui/Tabs.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Reader = Readonly<{ language: Language; organizerId: string; myRole: Seat; myEmail: string }>;

/** The value of `view` in the address that shows the reader's email alerts instead of the team. */
const ALERTS = "alerts";

/** The team, the drawer that is open over it, and what can be done with each line. Only the owner opens any. */
function usePeople({ language, organizerId, myRole }: Reader) {
  const api = `/v1/organizers/${organizerId}`;
  const owner = myRole === "owner";
  const team = useTeam(api);
  const { editing, adding, add, edit, editHref, close } = useDrawerAddress();
  const { say } = useToast();
  const opened = useOpened(team.members, owner ? editing : null);
  const inviting = owner && adding;
  const open = inviting || opened !== null;
  const answered = useAnswered(open, close);
  const dead = (adding || editing !== null) && !open;
  useDropDeadLink(team.read.state.kind === "ready" && dead, close);
  const done = (says: string) => (open ? answered({ says, settled: true }) : say(says));
  const acts = useTeamActs({ language, api, owner, edit, done });
  return {
    owner,
    team,
    opened,
    inviting,
    add,
    /** An editor's events, which only the owner chooses. */
    opens: ({ id, role }: Member) =>
      owner && role === "editor" ? { href: editHref(id), open: () => edit(id) } : undefined,
    acts,
    form: { language, api, close, done },
  };
}

type PeopleView = ReturnType<typeof usePeople>;

/** Everybody on the team, and the drawer one of them or the button in the header opens. */
function People({
  reader: { language, myEmail },
  people: { owner, team, opened, inviting, opens, acts, form },
}: Readonly<{ reader: Reader; people: PeopleView }>) {
  const { read, members, invites, events } = team;
  return (
    <>
      <Awaited language={language} read={read}>
        <TeamList
          language={language}
          team={{ members, invites, events: owner ? events.list : [] }}
          myEmail={myEmail}
          acts={acts}
          opens={opens}
        />
      </Awaited>
      {inviting ? <InviteDrawer {...form} events={events} /> : null}
      {opened?.role === "owner" ? <OwnerDrawer {...form} /> : null}
      {opened?.role === "editor" ? (
        <AccessDrawer
          key={opened.id}
          {...form}
          member={opened}
          events={events}
          menu={acts.editorItems(opened)}
        />
      ) : null}
    </>
  );
}

/** The page's name with its one action, and its two views. */
function Head({
  language,
  alerts,
  people: { owner, add, acts },
  turn,
}: Readonly<{
  language: Language;
  alerts: boolean;
  people: PeopleView;
  turn: (alerts: boolean) => void;
}>) {
  const t = useTranslator(language);
  return (
    <>
      <PageHeader
        title={t("staff.team")}
        state={alerts ? <Badge tone="warning">{t("office.notSentYet")}</Badge> : undefined}
        info={alerts ? infoTip(t, "alerts.hint") : undefined}
        primary={
          owner && !alerts ? (
            <Button variant="primary" onClick={add}>
              <Icon name="plus" />
              {t("staff.inviteEditor")}
            </Button>
          ) : undefined
        }
        menu={
          owner ? undefined : (
            <RowMenu language={language} title={t("staff.team")} items={acts.leaveItems} />
          )
        }
      />
      <Tabs
        label={t("staff.team")}
        items={[
          {
            key: "team",
            label: t("staff.members"),
            current: !alerts,
            select: () => turn(false),
          },
          { key: ALERTS, label: t("alerts.title"), current: alerts, select: () => turn(true) },
        ]}
      />
    </>
  );
}

/**
 * An organizer's team (FR-1011 to FR-1013, FR-1723, FR-1724): everybody sees who is on it, the owner invites, chooses
 * what an editor may open, removes and hands over. Beside it stands what the reader hears about by email (FR-1727).
 */
export function TeamPage(reader: Reader) {
  const { language } = reader;
  const people = usePeople(reader);
  const { read, turn } = useAddress(["view"]);
  const alerts = read("view") === ALERTS;
  useKeptFocus();
  return (
    <Stack>
      <Head
        language={language}
        alerts={alerts}
        people={people}
        turn={(there) => turn(there ? { view: ALERTS } : {})}
      />
      {alerts ? (
        <Alerts language={language} api={people.form.api} />
      ) : (
        <People reader={reader} people={people} />
      )}
      {people.acts.dialogs}
    </Stack>
  );
}
