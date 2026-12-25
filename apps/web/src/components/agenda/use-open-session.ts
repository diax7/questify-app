"use client";

import type { TeamSession } from "@questify/shared";
import type { Agenda } from "#src/components/agenda/use-agenda.ts";
import { useDropDeadLink, useOpened } from "#src/components/inbox/use-opened.ts";
import { placeKey, type Lane } from "#src/lib/agenda-lanes.ts";
import {
  newSession,
  sessionAgain,
  sessionTyped,
  type SessionTyped,
} from "#src/lib/session-form.ts";
import { isTime } from "#src/lib/wall-clock.ts";
import { useAddress } from "#src/ui/address.tsx";

/** What the page can have open: a session's form, a new one, a list of them, a message, or what a survey brought in. */
const KINDS = ["edit", "new", "import", "message", "answers"] as const;
/** A new session starts at a time (`at`), in a place (`in`), or as one more of a saved one (`like`). */
const ADDRESS = [...KINDS, "at", "in", "like"] as const;
/** All of it, and the day that is shown. */
const WHOLE = [...ADDRESS, "day"] as const;
/** Those that name a session. */
const NAMING = ["edit", "message", "answers", "like"] as const;

/** What stands over the agenda; `start` is what a form holds at first. */
export type Open =
  | Readonly<{ kind: "new"; session: null; start: SessionTyped; key: string }>
  | Readonly<{ kind: "edit"; session: TeamSession; start: SessionTyped; key: string }>
  | Readonly<{ kind: "message"; session: TeamSession }>
  | Readonly<{ kind: "answers"; session: TeamSession }>
  | Readonly<{ kind: "import" }>;

/** What the address asks for, as it is written there. */
type Asked = Readonly<{ kind: (typeof KINDS)[number]; id: string | null; at: string; in: string }>;

function askedOf(read: (name: (typeof ADDRESS)[number]) => string | null): Asked | null {
  const kind = KINDS.find((name) => read(name) !== null);
  const id = NAMING.map((name) => read(name)).find((value) => value !== null) ?? null;
  return kind === undefined ? null : { kind, id, at: read("at") ?? "", in: read("in") ?? "" };
}

/** What a new session holds: one more of a saved one, or an hour where the agenda was pressed. */
function newStart(
  { at, in: key }: Asked,
  like: TeamSession | null,
  { clock, places }: Agenda,
  usual: string,
): SessionTyped {
  const place = places.find((one) => placeKey(one) === key);
  return like === null
    ? newSession(isTime(at) ? at : usual, clock, place)
    : sessionAgain(like, clock);
}

/** What is open, with the session it is about; null for a session that is not there. */
function openOf(asked: Asked, row: TeamSession | null, agenda: Agenda, usual: string): Open | null {
  const { kind, id } = asked;
  if (kind === "import") {
    return { kind };
  }
  if (kind === "new") {
    const start = newStart(asked, row, agenda, usual);
    const gone = id !== null && row === null;
    return gone ? null : { kind, session: null, start, key: `new ${String(id)}` };
  }
  if (row === null) {
    return null;
  }
  return kind === "edit"
    ? { kind, session: row, start: sessionTyped(row, agenda.clock.zone), key: row.id }
    : { kind, session: row };
}

/** The address of everything the agenda opens over its days, and what is open now. `usual` is when a new one starts. */
export function useOpenSession(agenda: Agenda, usual: string) {
  const { needs, sessions, changes } = agenda;
  const address = useAddress(ADDRESS);
  const whole = useAddress(WHOLE);
  const asked = askedOf(address.read);
  const row = useOpened(sessions, asked === null ? null : asked.id);
  const open = changes && asked !== null ? openOf(asked, row, agenda, usual) : null;
  const dead = asked !== null && open === null;
  useDropDeadLink(needs.state.kind === "ready" && dead, address.close);
  return {
    open,
    close: address.close,
    href: address.href,
    hrefOf: ({ id }: TeamSession): string => address.href({ edit: id }),
    add: () => address.open({ new: "1" }),
    paste: () => address.open({ import: "1" }),
    /** Shows a day with nothing open over it, whatever was open when it was asked for. */
    show: (day: string) => whole.turn({ day }),
    start: (at: string, lane: Lane | undefined) =>
      address.open({ new: "1", at, in: lane === undefined ? "" : lane.key }),
  };
}

export type OpenSession = ReturnType<typeof useOpenSession>;
