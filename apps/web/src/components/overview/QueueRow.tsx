"use client";

import { FlagDrawer } from "#src/components/inbox/FlagDrawer.tsx";
import { FlagRow } from "#src/components/inbox/FlagsPage.tsx";
import { TicketRow } from "#src/components/inbox/HelpPage.tsx";
import { RequestRow, type RequestAnswers } from "#src/components/inbox/JoinRequests.tsx";
import { SubmissionDrawer } from "#src/components/inbox/SubmissionDrawer.tsx";
import { SubmissionRow } from "#src/components/inbox/SubmissionsPage.tsx";
import { TicketDrawer } from "#src/components/inbox/TicketDrawer.tsx";
import { eventApi, eventPages, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import type { QueueLine } from "#src/lib/queue.ts";

/** Which event it is and who looks at it: all the queue needs, so that Home can show it as well. */
export type QueueOf = Pick<EventInfo, "language" | "organizerId" | "eventId" | "owner">;

/** One thing that waits, looking as it does in the list of its own page. */
export function QueueRow({
  info,
  line,
  href,
  open,
  answers,
}: Readonly<{
  info: QueueOf;
  line: QueueLine;
  /** The address of its drawer over this page. */
  href: string;
  open: () => void;
  answers: RequestAnswers;
}>) {
  const row = { language: info.language, rowKey: line.id, href, open };
  switch (line.kind) {
    case "prize":
    case "request":
      return <TicketRow {...row} ticket={line.ticket} />;
    case "submission":
      return <SubmissionRow {...row} item={line.item} />;
    case "flag":
      return <FlagRow {...row} line={line.flag} />;
    case "join":
      return (
        <RequestRow
          language={info.language}
          pages={eventPages(info)}
          request={line.request}
          rowKey={line.id}
          answers={answers}
        />
      );
  }
}

/** What waits, opened over this page with the very form its own page has. A row without a drawer has nothing to open. */
export function QueueDrawer({
  info,
  line,
  close,
  done,
}: Readonly<{
  info: QueueOf;
  line: QueueLine;
  close: () => void;
  /** It is dealt with; `says` is what to say about it. */
  done: (says: string) => void;
}>) {
  const around = {
    language: info.language,
    api: eventApi(info),
    pages: eventPages(info),
    close,
    done,
  };
  switch (line.kind) {
    case "prize":
    case "request":
      return <TicketDrawer {...around} ticket={line.ticket} />;
    case "submission":
      return <SubmissionDrawer {...around} item={line.item} />;
    case "flag":
      return <FlagDrawer {...around} id={line.flag.id} line={line.flag} owner={info.owner} />;
    case "join":
      return null;
  }
}
