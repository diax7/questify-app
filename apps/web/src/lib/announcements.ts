import {
  ANNOUNCEMENT_BODY_MAX,
  ANNOUNCEMENT_FIELDS,
  ANNOUNCEMENT_SCHEDULE_MIN_MINUTES,
  ANNOUNCEMENT_TITLE_MAX,
  announcementPageSchema,
  announcementTextIssue,
  checkAnnouncement,
  cleanAnnouncementText,
  fieldsToCheck,
  toInstant,
  type AnnouncementBody,
  type AnnouncementField,
  type AnnouncementView,
  type Language,
  type MessageKey,
} from "@questify/shared";
import { isRecord } from "#src/lib/is-record.ts";
import type { Page } from "#src/lib/use-pages.ts";

/** The API gives at most this many announcements at once. */
export const ANNOUNCEMENTS_MOST = 30;

/** One answer with announcements; `next` is what the address asks for to get the ones after it. */
export function readAnnouncements(body: unknown): Page<AnnouncementView, null> | undefined {
  const page = announcementPageSchema.safeParse(body).data;
  return page === undefined
    ? undefined
    : {
        rows: page.announcements,
        next: page.next === null ? null : new URLSearchParams(page.next).toString(),
        extra: null,
      };
}

/** Who can be reached now: the active members, or the rehearsal accounts before the event is live. */
export type Audience = Readonly<{ members: number; phase: string }>;

/** The answer of `GET …/announcements/preview`; undefined for another shape. */
export const readAudience = (body: unknown): Audience | undefined =>
  isRecord(body) && typeof body["members"] === "number" && typeof body["phase"] === "string"
    ? { members: body["members"], phase: body["phase"] }
    : undefined;

/** The title and the text of a message in one of its two languages. */
export const inLanguage = (
  one: Readonly<Record<AnnouncementField, string>>,
  language: Language,
): Readonly<{ title: string; body: string }> =>
  language === "ar"
    ? { title: one.titleAr, body: one.bodyAr }
    : { title: one.titleEn, body: one.bodyEn };

export const blankAnnouncement = (): AnnouncementBody => ({
  titleAr: "",
  titleEn: "",
  bodyAr: "",
  bodyEn: "",
});

/** The most characters of one of the texts. */
export const announcementMax = (field: AnnouncementField): number =>
  field.startsWith("title") ? ANNOUNCEMENT_TITLE_MAX : ANNOUNCEMENT_BODY_MAX;

const ISSUE_KEYS: Readonly<Record<string, MessageKey>> = {
  required: "announcements.page.issue.required",
  too_long: "announcements.page.issue.tooLong",
  looks_like_address: "announcements.page.issue.looksLikeAddress",
  looks_like_phone: "announcements.page.issue.looksLikePhone",
  control_characters: "announcements.page.issue.controlCharacters",
  "sendAt:required": "announcements.page.issue.sendAt.required",
  "sendAt:past": "announcements.page.issue.sendAt.past",
  "sendAt:too_far": "announcements.page.issue.sendAt.tooFar",
  "sendAt:before_start": "announcements.page.issue.sendAt.beforeStart",
  "sendAt:after_end": "announcements.page.issue.sendAt.afterEnd",
};

export const announcementIssueKey = (issue: string): MessageKey =>
  ISSUE_KEYS[issue] ?? "announcements.page.issue.required";

type FourTexts = Readonly<Record<AnnouncementField, string>>;

/** The four texts of a message as they are sent: no doubled or hidden characters, Western digits. */
export const cleanTexts = (draft: FourTexts): FourTexts => ({
  titleAr: cleanAnnouncementText(draft.titleAr),
  titleEn: cleanAnnouncementText(draft.titleEn),
  bodyAr: cleanAnnouncementText(draft.bodyAr),
  bodyEn: cleanAnnouncementText(draft.bodyEn),
});

/**
 * What `issueOf` finds wrong with one of the texts as it stands, or null; also null for one that is not written while its
 * other language is.
 */
export function problemIn<Issue>(
  draft: FourTexts,
  field: AnnouncementField,
  issueOf: (text: string, field: AnnouncementField) => Issue | null,
): Issue | null {
  const texts = cleanTexts(draft);
  return fieldsToCheck(texts).includes(field) ? issueOf(texts[field], field) : null;
}

/** What is wrong with one of the texts of an announcement as it stands, or null. */
export const textProblemOf = (draft: AnnouncementBody, field: AnnouncementField): string | null =>
  problemIn(draft, field, announcementTextIssue);

/** What is wrong with the time an announcement is to go out: none chosen, or one that comes too soon; else null. */
export function timeProblemOf(local: string, zone: string, now: number): string | null {
  const least = now + ANNOUNCEMENT_SCHEDULE_MIN_MINUTES * 60_000;
  try {
    return toInstant(local, zone).getTime() < least ? "sendAt:past" : null;
  } catch {
    return "sendAt:required";
  }
}

/** The field a refused announcement was refused for, and why; null for a refusal that is about none. */
export function refusedAnnouncement(
  body: unknown,
): Readonly<{ field: AnnouncementField | "sendAt"; issue: string }> | null {
  const details = isRecord(body) && isRecord(body["details"]) ? body["details"] : {};
  const issue = details["issue"];
  if (typeof issue !== "string" || !Object.hasOwn(ISSUE_KEYS, issue)) {
    return null;
  }
  if (issue.startsWith("sendAt:")) {
    return { field: "sendAt", issue };
  }
  const field = ANNOUNCEMENT_FIELDS.find((one) => one === details["field"]);
  return field === undefined ? null : { field, issue };
}

export function announcementPayload(
  draft: AnnouncementBody,
  later: boolean,
  local: string,
  zone: string,
): AnnouncementBody | null {
  const checked = checkAnnouncement(draft);
  if (!checked.ok) return null;
  try {
    const sendAt = later ? toInstant(local, zone) : null;
    return {
      titleAr: checked.draft.titleAr,
      titleEn: checked.draft.titleEn,
      bodyAr: checked.draft.bodyAr,
      bodyEn: checked.draft.bodyEn,
      sendAt: sendAt?.toISOString() ?? null,
    };
  } catch {
    return null;
  }
}
