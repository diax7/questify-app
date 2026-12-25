import {
  SESSION_CSV_COLUMNS,
  sessionReportCsv,
  teamSessionListSchema,
  type MessageKey,
  type TeamSession,
} from "@questify/shared";

/** The event's sessions in the answer that lists them; undefined for anything else. */
export const readSessions = (body: unknown): readonly TeamSession[] | undefined =>
  teamSessionListSchema.safeParse(body).data?.sessions;

const ISSUE_KEYS: Readonly<Record<string, MessageKey>> = {
  session: "sessions.issue.session",
  kind: "sessions.issue.kind",
  title: "sessions.issue.title",
  titleAr: "sessions.issue.titleAr",
  titleEn: "sessions.issue.titleEn",
  descriptionAr: "sessions.issue.descriptionAr",
  descriptionEn: "sessions.issue.descriptionEn",
  placeAr: "sessions.issue.placeAr",
  placeEn: "sessions.issue.placeEn",
  startsAt: "sessions.issue.startsAt",
  endsAt: "sessions.issue.endsAt",
  "endsAt:before_start": "sessions.issue.endsAtBeforeStart",
  "endsAt:too_long": "sessions.issue.endsAtTooLong",
  "startsAt:outside_event": "sessions.issue.outsideEvent",
  access: "sessions.issue.access",
  seats: "sessions.issue.seats",
  speakers: "sessions.issue.speakers",
  closesAt: "sessions.issue.closesAt",
  questId: "sessions.issue.questId",
  reminderMinutes: "sessions.issue.reminderMinutes",
  points: "sessions.issue.points",
  rows: "sessions.issue.rows",
};

/** The message for an issue the form or the database named; an unknown one reads as the general refusal. */
export const sessionIssueKey = (issue: string): MessageKey =>
  ISSUE_KEYS[issue] ?? "sessions.issue.session";

/** The import file's first row and one example row, so a spreadsheet can start from it. */
export function sessionTemplateCsv(): string {
  const example = [
    "talk",
    "Opening talk",
    "كلمة الافتتاح",
    "2026-11-02 10:00",
    "2026-11-02 11:00",
    "Main hall",
    "القاعة الرئيسية",
    "Sara; Omar",
    "",
    "",
    "registration",
    "100",
    "50",
  ];
  return `${SESSION_CSV_COLUMNS.join(",")}\r\n${example.join(",")}\r\n`;
}

/** The attendance report with the page's column names. */
export function sessionReport(
  sessions: readonly TeamSession[],
  zone: string,
  names: Readonly<
    Record<
      | "title"
      | "type"
      | "start"
      | "place"
      | "seats"
      | "registered"
      | "attended"
      | "walkIns"
      | "noShows",
      string
    >
  >,
): string {
  return sessionReportCsv(sessions, zone, [
    names.title,
    names.type,
    names.start,
    names.place,
    names.seats,
    names.registered,
    names.attended,
    names.walkIns,
    names.noShows,
  ]);
}
