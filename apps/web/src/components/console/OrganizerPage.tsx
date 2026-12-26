"use client";

import { formatNumber, type Language, type MessageKey } from "@questify/shared";
import { useState, type ReactNode } from "react";
import { OnePage } from "#src/components/console/Answer.tsx";
import { EndSessionsDialog, type SignedIn } from "#src/components/console/EndSessions.tsx";
import { History } from "#src/components/console/History.tsx";
import { OrganizerFeatures } from "#src/components/console/OrganizerFeatures.tsx";
import {
  OwnerEmailDialog,
  OwnerEmailNote,
  isWaiting,
} from "#src/components/console/OwnerEmail.tsx";
import { SuspendDialog, SuspendedNote, type Subject } from "#src/components/console/Suspend.tsx";
import { useTab } from "#src/components/console/use-tab.ts";
import { nameIn } from "#src/lib/console.ts";
import {
  ORGANIZERS_API,
  byNearness,
  readOrganizerDetail,
  type OrganizerDetail,
} from "#src/lib/console-organizers.ts";
import { translatorFor } from "#src/lib/language.ts";
import { dayOf } from "#src/lib/saudi-time.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import { Facts, List, ListRow } from "#src/ui/ListRow.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { Tabs } from "#src/ui/Tabs.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Props = Readonly<{ language: Language; detail: OrganizerDetail }>;
/** What the tabs share: the admin who looks at the page, and what is done after a change. */
type Within = Props & Readonly<{ ownId: string; done: (says: string) => void }>;

/** How an event stands, for a list of them: a live one stands out. */
function EventState({
  language,
  event,
}: Readonly<{ language: Language; event: OrganizerDetail["events"][number] }>) {
  const t = translatorFor(language);
  return (
    <>
      <Badge tone={event.statusNow === "live" ? "success" : "neutral"}>
        {t(`events.status.${event.statusNow}` as MessageKey)}
      </Badge>
      {event.suspension === null ? null : (
        <Badge tone="danger">{t("console.organizers.status.paused")}</Badge>
      )}
    </>
  );
}

function Events({ language, detail }: Props) {
  const t = translatorFor(language);
  if (detail.events.length === 0) {
    return <StateView art="guide-sleep" title={t("console.organizer.noEvents")} />;
  }
  return (
    <List label={t("console.organizer.events")}>
      {byNearness(detail.events).map((event) => (
        <ListRow
          key={event.id}
          language={language}
          title={nameIn(event.name, language)}
          href={`/${language}/console/events/${event.id}`}
          state={<EventState language={language} event={event} />}
          facts={[
            <bdi key="code" dir="ltr">
              {event.joinCode}
            </bdi>,
          ]}
          figure={event.startsAt === null ? null : dayOf(event.startsAt, language)}
        />
      ))}
    </List>
  );
}

function Team({ language, detail, ownId, done }: Within) {
  const t = translatorFor(language);
  const [ending, setEnding] = useState<SignedIn | null>(null);
  return (
    <>
      <List label={t("console.organizer.team")}>
        {detail.team.map((member) => (
          <ListRow
            key={member.staffUserId}
            language={language}
            title={member.email}
            state={<Badge>{t(`staff.role.${member.role}`)}</Badge>}
            facts={[
              member.limited === null
                ? null
                : t("console.organizer.limited", { count: formatNumber(member.limited, language) }),
            ]}
            // Nobody ends their own sessions here: the API refuses it.
            menu={[
              member.staffUserId !== ownId && {
                label: t("console.staffSessions.open"),
                icon: "signOut",
                danger: true,
                select: () => setEnding(member),
              },
            ]}
          />
        ))}
      </List>
      {ending === null ? null : (
        <EndSessionsDialog
          language={language}
          who={ending}
          close={() => setEnding(null)}
          done={(says) => {
            setEnding(null);
            done(says);
          }}
        />
      )}
    </>
  );
}

const TABS = ["events", "team", "features", "history"] as const;

/** The four parts of the page, one at a time. */
function Parts({ language, detail, ownId, done }: Within) {
  const t = translatorFor(language);
  const [tab, show] = useTab(TABS);
  const names = {
    events: `${t("console.organizer.events")} ${formatNumber(detail.events.length, language)}`,
    team: `${t("console.organizer.team")} ${formatNumber(detail.team.length, language)}`,
    features: t("hq.tab.features"),
    history: t("history.title"),
  };
  const parts: Readonly<Record<(typeof TABS)[number], ReactNode>> = {
    events: <Events language={language} detail={detail} />,
    team: <Team language={language} detail={detail} ownId={ownId} done={done} />,
    features: <OrganizerFeatures language={language} organizer={detail.organizer} />,
    history: (
      <History
        language={language}
        entries={detail.history}
        eventNameOf={(id) => {
          const event = detail.events.find((one) => one.id === id);
          return event === undefined ? null : nameIn(event.name, language);
        }}
      />
    ),
  };
  return (
    <>
      <Tabs
        label={detail.organizer.name}
        items={TABS.map((key) => ({
          key,
          label: names[key],
          current: key === tab,
          select: () => show(key),
        }))}
      />
      {parts[tab]}
    </>
  );
}

type Back = Readonly<{ href: string; label: string }>;
type Act = "email" | "suspend";

/** Its name, its owner and since when it is there; what is seldom done with it is in the menu. */
function Header({
  language,
  detail: { organizer, team, ownerEmailChange },
  back,
  open,
}: Props & Readonly<{ back: Back; open: (act: Act) => void }>) {
  const t = translatorFor(language);
  const suspended = organizer.suspension !== null;
  return (
    <PageHeader
      title={<bdi>{organizer.name}</bdi>}
      back={back}
      state={
        suspended ? <Badge tone="danger">{t("console.organizers.status.paused")}</Badge> : null
      }
      meta={
        <Facts
          facts={[
            team.find((member) => member.role === "owner")?.email,
            organizer.createdAt === null
              ? null
              : t("console.players.joined", { date: dayOf(organizer.createdAt, language) }),
          ]}
        />
      }
      menu={
        <RowMenu
          language={language}
          title={organizer.name}
          items={[
            !isWaiting(ownerEmailChange) && {
              label: t("console.ownerEmail.start"),
              icon: "mail",
              select: () => open("email"),
            },
            !suspended && {
              label: t("suspend.organizer"),
              icon: "pause",
              danger: true,
              select: () => open("suspend"),
            },
          ]}
        />
      }
    />
  );
}

function Organizer({
  language,
  detail,
  ownId,
  back,
  reload,
}: Props & Readonly<{ ownId: string; back: Back; reload: () => void }>) {
  const { say } = useToast();
  const [act, setAct] = useState<Act | null>(null);
  const { organizer, ownerEmailChange } = detail;
  const subject: Subject = { kind: "organizer", id: organizer.id, name: organizer.name };
  const close = () => setAct(null);
  const done = (says: string) => {
    close();
    say(says);
    reload();
  };
  return (
    <>
      <Header language={language} detail={detail} back={back} open={setAct} />
      {organizer.suspension === null ? null : (
        <SuspendedNote
          language={language}
          subject={subject}
          suspension={organizer.suspension}
          done={done}
        />
      )}
      <OwnerEmailNote language={language} change={ownerEmailChange} done={done} />
      <Parts language={language} detail={detail} ownId={ownId} done={done} />
      {act === "email" ? (
        <OwnerEmailDialog
          language={language}
          organizer={organizer}
          last={ownerEmailChange}
          others={detail.ownerOtherOrganizers}
          close={close}
          done={done}
        />
      ) : null}
      {act === "suspend" ? (
        <SuspendDialog language={language} subject={subject} close={close} done={done} />
      ) : null}
    </>
  );
}

/**
 * One organizer in the console (T-701): its events first, its team, its feature overrides and what was done, each a tab;
 * suspending it and changing its owner's sign-in email are in the page's menu. The API writes down every look.
 */
export function OrganizerPage({
  language,
  organizerId,
  ownId,
}: Readonly<{ language: Language; organizerId: string; ownId: string }>) {
  const t = translatorFor(language);
  const read = useConsoleRead(`${ORGANIZERS_API}/${organizerId}`, readOrganizerDetail);
  const back = { href: `/${language}/console/organizers`, label: t("console.organizer.back") };
  return (
    <OnePage language={language} read={read} title={t("console.organizers.title")} back={back}>
      {(detail) => (
        <Organizer
          language={language}
          detail={detail}
          ownId={ownId}
          back={back}
          reload={() => void read.reload()}
        />
      )}
    </OnePage>
  );
}
