"use client";

import { formatEventTime, formatNumber, type Language, type MessageKey } from "@questify/shared";
import { useState, type ReactNode } from "react";
import { Answer, OnePage } from "#src/components/console/Answer.tsx";
import { EventDecision } from "#src/components/console/EventDecision.tsx";
import { EventSupport } from "#src/components/console/EventSupport.tsx";
import { History } from "#src/components/console/History.tsx";
import { Part, Split } from "#src/components/console/Parts.tsx";
import { OpenItems, readSoon } from "#src/components/console/ReadinessPage.tsx";
import { SuspendDialog, SuspendedNote, type Subject } from "#src/components/console/Suspend.tsx";
import { nameIn, type ConsoleEvent } from "#src/lib/console.ts";
import { eventPath, readEventAnswer, type EventAnswer } from "#src/lib/console-event.ts";
import { didSomething } from "#src/lib/console-organizers.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { Badge, Meter, Notice } from "#src/ui/Feedback.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { FactList, Section } from "#src/ui/Section.tsx";
import { TextLink } from "#src/ui/Text.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Props = Readonly<{ language: Language; view: ConsoleEvent }>;

/** How many play, and how full it is when it has a limit. */
function Players({ language, view: { players, limit } }: Props): ReactNode {
  const count = formatNumber(players, language);
  if (limit.value === null) {
    return count;
  }
  return (
    <>
      {translatorFor(language)("hq.players", {
        count,
        limit: formatNumber(limit.value, language),
      })}
      <Meter share={Math.min(1, players / Math.max(1, limit.value))} />
    </>
  );
}

/** Whose event it is, when and where it takes place, how to get in and how many did. */
function EventFacts({ language, view }: Props) {
  const t = translatorFor(language);
  const { event } = view;
  const { organizer, ownerEmail, venue } = event;
  const title = t("console.player.ledger.event");
  const moment = (at: string) => formatEventTime(new Date(at), event.timezone, language);
  return (
    <Section title={title} look="sub">
      <FactList label={title}>
        <dt>{t("console.usage.players")}</dt>
        <dd>
          <Players language={language} view={view} />
        </dd>
        <dt>{t("hq.organizer")}</dt>
        <dd>
          <TextLink href={`/${language}/console/organizers/${organizer.id}`}>
            <bdi>{organizer.name}</bdi>
          </TextLink>
        </dd>
        {ownerEmail === null ? null : (
          <>
            <dt>{t("hq.owner")}</dt>
            <dd>
              <bdi dir="ltr">{ownerEmail}</bdi>
            </dd>
          </>
        )}
        {event.startsAt === null ? null : (
          <>
            <dt>{t("events.field.startsAt")}</dt>
            <dd>{moment(event.startsAt)}</dd>
          </>
        )}
        {event.endsAt === null ? null : (
          <>
            <dt>{t("events.field.endsAt")}</dt>
            <dd>{moment(event.endsAt)}</dd>
          </>
        )}
        {venue === null || venue === undefined || nameIn(venue, language) === "" ? null : (
          <>
            <dt>{t("events.section.place")}</dt>
            <dd>
              <bdi>{nameIn(venue, language)}</bdi>
            </dd>
          </>
        )}
        <dt>{t("events.join.code")}</dt>
        <dd>
          <bdi dir="ltr">{event.joinCode}</bdi>
        </dd>
      </FactList>
    </Section>
  );
}

/**
 * What is still open of the owner's checklist, for an event that starts soon (T-618). Nothing for any other, but when it
 * cannot be read the page says so: nothing there would look like nothing open.
 */
function Readiness({ language, eventId }: Readonly<{ language: Language; eventId: string }>) {
  const read = useConsoleRead("/v1/admin/readiness", readSoon);
  const { state } = read;
  const event = state.kind === "ready" ? state.value.find(({ id }) => id === eventId) : undefined;
  return state.kind !== "failed" && event === undefined ? null : (
    <Section title={translatorFor(language)("console.readiness.title")} look="sub">
      <Answer language={language} read={read}>
        {() => (event === undefined ? null : <OpenItems language={language} event={event} />)}
      </Answer>
    </Section>
  );
}

/** Whether it has not started yet, so that what it still lacks matters. */
const isAhead = ({ statusNow }: ConsoleEvent["event"]): boolean =>
  statusNow === "draft" || statusNow === "scheduled";

/** Its name and how it stands; stopping it is in the menu, away from what is done every day. */
function Header({
  language,
  view,
  suspended,
  suspend,
}: Props & Readonly<{ suspended: boolean; suspend: () => void }>) {
  const t = translatorFor(language);
  const { event } = view;
  const name = nameIn(event.name, language);
  return (
    <PageHeader
      title={<bdi>{name}</bdi>}
      back={{
        href: `/${language}/console/organizers/${event.organizer.id}`,
        label: event.organizer.name,
      }}
      state={
        <>
          <Badge tone={event.statusNow === "live" ? "success" : "neutral"}>
            {t(`events.status.${event.statusNow}` as MessageKey)}
          </Badge>
          {suspended ? <Badge tone="danger">{t("console.organizers.status.paused")}</Badge> : null}
        </>
      }
      menu={
        suspended ? undefined : (
          <RowMenu
            language={language}
            title={name}
            items={[{ label: t("suspend.event"), icon: "pause", danger: true, select: suspend }]}
          />
        )
      }
    />
  );
}

function EventView({
  language,
  answer: { view, available, oversight },
  dashboardBase,
  reload,
  refresh,
}: Readonly<{
  language: Language;
  answer: EventAnswer;
  dashboardBase: string;
  reload: () => Promise<void>;
  /** Keeps what stands there when the answer does not come. */
  refresh: () => Promise<void>;
}>) {
  const t = translatorFor(language);
  const { say } = useToast();
  const [suspending, setSuspending] = useState(false);
  const { event } = view;
  const subject: Subject = { kind: "event", id: event.id, name: nameIn(event.name, language) };
  const { suspension, organizerSuspension, grants, history } = oversight;
  const done = (says: string): Promise<void> => {
    setSuspending(false);
    say(says);
    return reload();
  };
  return (
    <>
      <Header
        language={language}
        view={view}
        suspended={suspension !== null}
        suspend={() => setSuspending(true)}
      />
      {suspension === null ? null : (
        <SuspendedNote language={language} subject={subject} suspension={suspension} done={done} />
      )}
      {organizerSuspension === null ? null : (
        <Notice tone="danger">
          {t("suspend.byOrganizer", { reason: isolate(organizerSuspension.reason) })}
        </Notice>
      )}
      <Split side={<EventFacts language={language} view={view} />}>
        {/* A new state of the event starts its form anew: a request that was rejected, a draft that was activated. */}
        <EventDecision
          key={view.state}
          language={language}
          view={view}
          available={available}
          done={done}
          refresh={refresh}
        />
        {isAhead(event) ? <Readiness language={language} eventId={event.id} /> : null}
        <EventSupport
          language={language}
          event={subject}
          organizerId={event.organizer.id}
          grants={grants}
          dashboardBase={dashboardBase}
          done={done}
        />
        {history.some(didSomething) ? (
          <Part title={t("console.organizer.history")}>
            <History language={language} entries={history} as="h3" />
          </Part>
        ) : null}
      </Split>
      {suspending ? (
        <SuspendDialog
          language={language}
          subject={subject}
          close={() => setSuspending(false)}
          done={done}
        />
      ) : null}
    </>
  );
}

/**
 * One event in the console (FR-1021, FR-1402, FR-1729): whose it is and how it stands, then what Questify decided about
 * it, what it still lacks, support access and what was done. Suspending it is in the page's menu.
 */
export function EventPage({
  language,
  eventId,
  dashboardBase,
}: Readonly<{
  language: Language;
  eventId: string;
  /** Where support opens the organizer's dashboard; the public host's origin once the console has its own (Q-692). */
  dashboardBase: string;
}>) {
  const t = translatorFor(language);
  const read = useConsoleRead(eventPath(eventId), readEventAnswer);
  return (
    <OnePage
      language={language}
      read={read}
      title={t("console.player.ledger.event")}
      back={{ href: `/${language}/console/organizers`, label: t("console.organizer.back") }}
    >
      {(answer) => (
        <EventView
          language={language}
          answer={answer}
          dashboardBase={dashboardBase}
          reload={read.reload}
          refresh={read.refresh}
        />
      )}
    </OnePage>
  );
}
