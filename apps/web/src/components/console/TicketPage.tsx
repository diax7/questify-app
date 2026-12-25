"use client";

import { TICKET_TEXT_MAX, type Language } from "@questify/shared";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { OnePage } from "#src/components/console/Answer.tsx";
import styles from "#src/components/console/console.module.css";
import { Stamp } from "#src/components/console/Days.tsx";
import { ReplyForm } from "#src/components/inbox/ReplyForm.tsx";
import { NoteDialog } from "#src/components/organizer/NoteDialog.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { TicketPhoto } from "#src/components/TicketPhoto.tsx";
import { nameIn } from "#src/lib/console.ts";
import { clockOf } from "#src/lib/console-organizers.ts";
import {
  TICKETS_API,
  deviceLine,
  readConsoleTicket,
  type ConsoleTicketDetail,
} from "#src/lib/console-tickets.ts";
import { translatorFor } from "#src/lib/language.ts";
import { handleOf } from "#src/lib/players.ts";
import { kindKey, outcomeKey } from "#src/lib/tickets.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import { Facts, List, ListRow } from "#src/ui/ListRow.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { FactList, Section, SubHeading } from "#src/ui/Section.tsx";
import { Prose, TextLink } from "#src/ui/Text.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type About = Readonly<{ language: Language; ticket: ConsoleTicketDetail }>;
type Back = Readonly<{ href: string; label: string }>;

/** Where it comes from: the event and its organizer, who it is about, the phone it was written on, and when. */
function TicketFacts({ language, ticket }: About) {
  const t = translatorFor(language);
  const { event, device, reportedUsername } = ticket;
  return (
    <FactList label={t("hq.ticket.details")}>
      <dt>{t("console.tickets.source")}</dt>
      <dd>{t(event === null ? "console.tickets.direct" : "console.tickets.escalated")}</dd>
      {event === null ? null : (
        <>
          <dt>{t("console.player.ledger.event")}</dt>
          <dd>
            <TextLink href={`/${language}/console/events/${event.eventId}`}>
              <bdi>{nameIn(event.name, language)}</bdi>
            </TextLink>
          </dd>
          <dt>{t("hq.organizer")}</dt>
          <dd>
            <TextLink href={`/${language}/console/organizers/${event.organizerId}`}>
              <bdi>{event.organizerName ?? ""}</bdi>
            </TextLink>
          </dd>
        </>
      )}
      {reportedUsername === null ? null : (
        <>
          <dt>{t("hq.ticket.reported")}</dt>
          <dd>
            <bdi>{handleOf(reportedUsername, language)}</bdi>
          </dd>
        </>
      )}
      {device === null ? null : (
        <>
          <dt>{t("console.tickets.device")}</dt>
          <dd>
            <bdi dir="ltr">{deviceLine(device)}</bdi>
          </dd>
        </>
      )}
      <dt>{t("hq.ticket.sent")}</dt>
      <dd>{clockOf(ticket.createdAt, language)}</dd>
    </FactList>
  );
}

/** The same in one closed line under the request, with its links once it is opened. */
function Details({ language, ticket }: About) {
  const t = translatorFor(language);
  const id = useId();
  const [opened, setOpened] = useState(false);
  const { event, device, reportedUsername } = ticket;
  return (
    <List flat label={t("hq.ticket.details")}>
      <ListRow
        language={language}
        title={t("hq.ticket.details")}
        opens={{ id, opened, toggle: () => setOpened(!opened) }}
        facts={[
          reportedUsername === null
            ? null
            : t("hq.fact", {
                name: t("hq.ticket.reported"),
                value: handleOf(reportedUsername, language),
              }),
          event === null ? t("console.tickets.direct") : nameIn(event.name, language),
          device === null ? null : (
            <span key="device" dir="ltr">
              {deviceLine(device)}
            </span>
          ),
          <Stamp key="sent" language={language} at={ticket.createdAt} />,
        ]}
      />
      {opened ? (
        <li id={id} className={styles.opened}>
          <TicketFacts language={language} ticket={ticket} />
        </li>
      ) : null}
    </List>
  );
}

/** What somebody wrote along with the request, under who that was and when. */
function Note({
  language,
  from,
  by = null,
  at,
  note,
}: Readonly<{ language: Language; from: string; by?: string | null; at: string; note: string }>) {
  return (
    <div>
      <Facts facts={[from, by, <Stamp key="at" language={language} at={at} />]} />
      <p dir="auto">{note}</p>
    </div>
  );
}

/** Why Questify sent it back before, and what the event's team wrote when it passed the request on. */
function Notes({ language, ticket: { escalation, returned } }: About) {
  const t = translatorFor(language);
  return (
    <>
      {returned === null ? null : (
        <Note language={language} from={t("hq.ticket.fromQuestify")} {...returned} />
      )}
      {escalation === null ? null : (
        <Note language={language} from={t("hq.ticket.fromTeam")} {...escalation} />
      )}
    </>
  );
}

/** The answer it got, from whom and when. */
function GivenAnswer({ language, ticket }: About) {
  const t = translatorFor(language);
  const { answeredBy, closedAt, outcome, reply } = ticket;
  const solved = outcome === "solved";
  return (
    <>
      {reply === null ? null : (
        <>
          <SubHeading>{t("liveOps.replyLabel")}</SubHeading>
          <Prose dir="auto">{reply}</Prose>
        </>
      )}
      <Facts
        facts={[
          answeredBy === null
            ? t(solved ? "tickets.closedByQuestify" : "tickets.answeredByQuestify")
            : t(solved ? "tickets.closedBy" : "tickets.answeredBy", { name: answeredBy }),
          closedAt === null ? null : clockOf(closedAt, language),
        ]}
      />
    </>
  );
}

/** Gives the request back to the event's team, with the reason it reads. Only for one that team passed on. */
function SendBack({
  language,
  ticketId,
  cancel,
  done,
}: Readonly<{
  language: Language;
  ticketId: string;
  cancel: () => void;
  done: (says: string) => void;
}>) {
  const t = translatorFor(language);
  const { busy, send } = useChange(language, TICKETS_API);
  const sendBack = async (note: string) => {
    const answer = await send({
      method: "POST",
      path: `/${ticketId}/return`,
      payload: { note },
    });
    if (answer !== null) {
      done(t("hq.ticket.sentBack"));
    }
  };
  return (
    <NoteDialog
      language={language}
      title={t("hq.ticket.sendBack.title")}
      label={t("console.tickets.returnNote")}
      missing={t("hq.reject.missing")}
      max={TICKET_TEXT_MAX}
      action={t("hq.ticket.sendBack")}
      busy={busy}
      cancel={cancel}
      send={(note) => void sendBack(note)}
    />
  );
}

function Ticket({ language, ticket, back }: About & Readonly<{ back: Back }>) {
  const t = translatorFor(language);
  const router = useRouter();
  const { say } = useToast();
  const [returning, setReturning] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const textId = useId();
  const open = ticket.status === "open";
  const who = handleOf(ticket.username, language);
  // What was dealt with is out of the queue, so the queue is where the next one is.
  const done = (says: string) => {
    say(says);
    router.push(back.href);
  };
  return (
    <>
      <PageHeader
        title={<bdi>{who}</bdi>}
        back={back}
        state={
          <>
            <Badge>{t(kindKey(ticket.kind))}</Badge>
            {open ? null : <Badge>{t(outcomeKey(ticket))}</Badge>}
            {ticket.marked ? <Badge tone="warning">{t("tickets.marked")}</Badge> : null}
          </>
        }
        menu={
          open && ticket.event !== null ? (
            <RowMenu
              language={language}
              title={who}
              items={[
                {
                  label: t("console.tickets.return"),
                  icon: "undo",
                  select: () => setReturning(true),
                },
              ]}
            />
          ) : undefined
        }
      />
      <div className={styles.narrow}>
        <Section title={t("hq.ticket.text")} look="sub">
          <Prose id={textId} dir="auto">
            {ticket.text}
          </Prose>
          <TicketPhoto language={language} url={ticket.photoUrl} />
          <Notes language={language} ticket={ticket} />
          <Details language={language} ticket={ticket} />
          {open ? (
            <ReplyForm
              language={language}
              api="/v1/admin"
              ticketId={ticket.id}
              field={field}
              textId={textId}
              seenAs="hq.ticket.seenAs"
              done={done}
            />
          ) : (
            <GivenAnswer language={language} ticket={ticket} />
          )}
        </Section>
      </div>
      {returning ? (
        <SendBack
          language={language}
          ticketId={ticket.id}
          cancel={() => setReturning(false)}
          done={(says) => {
            setReturning(false);
            done(says);
          }}
        />
      ) : null}
    </>
  );
}

/**
 * One help request in Questify's queue (T-312, FR-1823): what was asked and by whom, what the event's team wrote with
 * it, where it comes from in one line, and the reply right under it. One that a team passed on can go back to it, with a
 * note.
 */
export function TicketPage({
  language,
  ticketId,
}: Readonly<{ language: Language; ticketId: string }>) {
  const read = useConsoleRead(`${TICKETS_API}/${ticketId}`, readConsoleTicket);
  const title = translatorFor(language)("console.tickets.title");
  const back = { href: `/${language}/console/tickets`, label: title };
  return (
    <OnePage language={language} read={read} title={title} back={back}>
      {(ticket) => <Ticket key={ticket.id} language={language} ticket={ticket} back={back} />}
    </OnePage>
  );
}
