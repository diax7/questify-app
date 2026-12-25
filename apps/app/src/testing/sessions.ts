import type { MemberSession } from "@questify/shared";

let made = 0;

/** A session of the agenda for a test: open to everybody, an hour long, unless told otherwise. */
export function aSession(startsAt: string, over: Partial<MemberSession> = {}): MemberSession {
  made += 1;
  const id = `00000000-0000-4000-8000-${String(made).padStart(12, "0")}`;
  return {
    id,
    kind: "talk",
    title: { ar: `جلسة ${made}`, en: `Session ${made}` },
    description: { ar: null, en: null },
    place: { ar: "المنصة", en: "Sky deck" },
    speakers: [],
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + 3_600_000).toISOString(),
    access: "open",
    seats: null,
    seatsLeft: null,
    points: 0,
    registered: false,
    checkedIn: false,
    started: false,
    cancellable: false,
    status: "open",
    quest: null,
    ...over,
  };
}
