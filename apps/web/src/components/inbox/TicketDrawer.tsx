"use client";

import type { Language } from "@questify/shared";
import { useEffect, useId, useRef, useState } from "react";
import { Ago, Moment } from "#src/components/inbox/Ago.tsx";
import { AskQuestify } from "#src/components/inbox/AskQuestify.tsx";
import { personHref, personItem } from "#src/components/inbox/person.ts";
import { ReplyForm } from "#src/components/inbox/ReplyForm.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { TicketPhoto } from "#src/components/TicketPhoto.tsx";
import { handleOf } from "#src/lib/players.ts";
import { textFor } from "#src/lib/quests.ts";
import { staffShown } from "#src/lib/support-label.ts";
import {
  answeredByLine,
  isWaiting,
  kindKey,
  reportedLine,
  type TeamTicket,
} from "#src/lib/tickets.ts";
import { Avatar } from "#src/ui/Avatar.tsx";
import { Drawer } from "#src/ui/Drawer.tsx";
import { Badge, Muted } from "#src/ui/Feedback.tsx";
import { Facts } from "#src/ui/ListRow.tsx";
import { Changes } from "#src/ui/ReadOnly.tsx";
import { Stack, SubHeading } from "#src/ui/Section.tsx";
import { Prose, TextLink } from "#src/ui/Text.tsx";

type About = Readonly<{ language: Language; ticket: TeamTicket }>;

/** What Questify has to do with it: the note the team sent along, or the one Questify sent back with it. */
function QuestifyNote({ language, ticket }: About) {
  const t = useTranslator(language);
  const { escalation, returned } = ticket;
  if (ticket.queue === "questify" && escalation !== null) {
    return (
      <Muted dir="auto">
        {t("tickets.escalatedNote", { note: escalation.note })}
        {escalation.by === null
          ? null
          : ` · ${t("tickets.escalatedBy", { name: staffShown(escalation.by, language) })}`}
      </Muted>
    );
  }
  return isWaiting(ticket) && returned !== null ? (
    <Muted dir="auto" data-testid="returned">
      {t("tickets.returned", { note: returned.note })}
    </Muted>
  ) : null;
}

/** The answer it got, who gave it and when. */
function GivenAnswer({ language, ticket }: About) {
  const t = useTranslator(language);
  const by = answeredByLine(ticket, language);
  if (ticket.status !== "closed") {
    return null;
  }
  return (
    <Stack as="section" aria-label={t("liveOps.replyLabel")}>
      {ticket.reply === null ? null : (
        <>
          <SubHeading>{t("liveOps.replyLabel")}</SubHeading>
          <Prose dir="auto">{ticket.reply}</Prose>
        </>
      )}
      <Facts
        facts={[
          by,
          ticket.closedAt === null ? null : (
            <Moment key="at" iso={ticket.closedAt} language={language} />
          ),
        ]}
      />
    </Stack>
  );
}

/** What was asked, by whom and about which quest, with everything that came with it. */
function Asked({
  language,
  ticket,
  pages,
  textId,
}: About & Readonly<{ pages: string; textId: string }>) {
  const t = useTranslator(language);
  const reported = reportedLine(ticket, language);
  return (
    <Stack>
      <Facts
        facts={[
          ticket.quest === null ? t("tickets.eventWide") : textFor(ticket.quest.title, language),
          <Ago key="asked" iso={ticket.createdAt} language={language} />,
        ]}
      />
      <Prose id={textId} dir="auto">
        {ticket.text}
      </Prose>
      {reported === null || ticket.reported === null ? null : (
        <p dir="auto">
          <TextLink href={personHref(pages, ticket.reported.enrollmentId)}>{reported}</TextLink>
        </p>
      )}
      <TicketPhoto language={language} id={ticket.id} url={ticket.photoUrl} />
      <QuestifyNote language={language} ticket={ticket} />
      <GivenAnswer language={language} ticket={ticket} />
    </Stack>
  );
}

/**
 * One help request (T-310, T-312, FR-337): what was asked, by whom and about which quest, with the reply right under it
 * while the event's team can still answer; what Questify was told, or the answer it got, once it cannot. The list that
 * opened it decides what happens after `done`.
 */
export function TicketDrawer({
  language,
  api,
  pages,
  ticket,
  close,
  done,
}: About &
  Readonly<{
    /** The event's address in the API. */
    api: string;
    /** The address of the event's pages. */
    pages: string;
    close: () => void;
    /** The server has taken the answer; `says` is what to say about it. */
    done: (says: string) => void;
  }>) {
  const t = useTranslator(language);
  const field = useRef<HTMLTextAreaElement>(null);
  const [passing, setPassing] = useState(false);
  const [passed, setPassed] = useState<string | null>(null);
  const textId = useId();
  const waits = isWaiting(ticket) && passed === null;
  // Once it is Questify's, a reply that was begun here has nobody to go to: it goes first, then the drawer.
  useEffect(() => {
    if (passed !== null) {
      done(passed);
    }
  }, [passed]);
  const who = handleOf(ticket.username, language);
  return (
    <Drawer
      language={language}
      title={<bdi>{who}</bdi>}
      picture={
        <Avatar
          name={ticket.avatar}
          frame={ticket.frame}
          username={ticket.username ?? ""}
          size={44}
        />
      }
      state={
        <>
          <Badge>{t(kindKey(ticket.kind))}</Badge>
          {ticket.marked ? <Badge tone="warning">{t("tickets.marked")}</Badge> : null}
        </>
      }
      menu={[
        waits && {
          label: t("liveOps.askQuestify"),
          icon: "shield",
          select: () => setPassing(true),
        },
        personItem(language, pages, ticket),
      ]}
      close={close}
      first={waits ? field : undefined}
    >
      <Asked language={language} ticket={ticket} pages={pages} textId={textId} />
      {waits ? (
        <Changes>
          <ReplyForm
            language={language}
            api={api}
            ticketId={ticket.id}
            field={field}
            textId={textId}
            done={done}
          />
        </Changes>
      ) : null}
      {passing ? (
        <AskQuestify
          language={language}
          api={api}
          ticketId={ticket.id}
          cancel={() => setPassing(false)}
          done={setPassed}
        />
      ) : null}
    </Drawer>
  );
}
