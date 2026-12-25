import {
  asWritten,
  checkGroupPushText,
  groupPushAudienceSchema,
  groupPushListSchema,
  groupPushPreviewAnswerSchema,
  joinList,
  type City,
  type GroupPushBody,
  type GroupPushIssueCode,
  type GroupPushPreview,
  type GroupPushView,
  type Interest,
  type Language,
  type MessageKey,
  type MessageTemplateAdmin,
} from "@questify/shared";
import { cityName } from "#src/lib/cities.ts";
import { interestName } from "#src/lib/interests.ts";
import { translatorFor } from "#src/lib/language.ts";

/** The console's push to a group (T-706b, FR-1777). */
export const GROUP_PUSH_API = "/v1/admin/group-pushes";
export const GROUP_PUSH_PREVIEW_API = `${GROUP_PUSH_API}/preview`;

/** The reasons a text is refused, as the messages that say them in the admin's language. */
export const GROUP_PUSH_ISSUE_KEYS = {
  required: "console.messages.issue.required",
  tooLong: "console.messages.issue.tooLong",
  language: "console.messages.issue.language",
  titleNotAllowed: "console.messages.issue.titleNotAllowed",
  placeholderUnknown: "console.messages.issue.placeholderUnknown",
  placeholderMissing: "console.messages.issue.placeholderMissing",
  braces: "console.messages.issue.braces",
  brandMissing: "console.messages.issue.brandMissing",
  purposeMissing: "console.messages.issue.purposeMissing",
  smsPartsLimit: "console.messages.issue.smsPartsLimit",
  control_characters: "announcements.page.issue.controlCharacters",
  looks_like_address: "announcements.page.issue.looksLikeAddress",
  looks_like_phone: "announcements.page.issue.looksLikePhone",
} as const satisfies Record<GroupPushIssueCode, MessageKey>;

/** Each reader answers undefined when the body is not the expected shape, so a changed API shows the error state. */
export function readPushes(body: unknown): GroupPushView[] | undefined {
  const parsed = groupPushListSchema.safeParse(body);
  return parsed.success ? parsed.data.pushes : undefined;
}

export function readPreview(body: unknown): GroupPushPreview | undefined {
  const parsed = groupPushPreviewAnswerSchema.safeParse(body);
  return parsed.success ? parsed.data.preview : undefined;
}

/** The cities and interests there are; empty while they are not read. */
export type Places = Readonly<{ cities: readonly City[]; interests: readonly Interest[] }>;

/** Where players who said yes to offers get a push: a city, and what they like. "every city" when none is chosen. */
export function whereText(
  { cityId, interests }: Readonly<{ cityId: string | null; interests: readonly string[] }>,
  language: Language,
  places: Places,
): string {
  const city = places.cities.find((one) => one.id === cityId);
  const liked = interests.map((id) => {
    const known = places.interests.find((one) => one.id === id);
    return known === undefined ? id : interestName(known, language);
  });
  const named = [
    ...(cityId === null || cityId === ""
      ? []
      : [city === undefined ? cityId : cityName(city, language)]),
    ...liked,
  ];
  return named.length === 0
    ? translatorFor(language)("console.push.row.anywhere")
    : joinList(named, language);
}

export type PushDraft = Readonly<{
  kind: "event" | "promo";
  joinCode: string;
  /** A city id, or an empty text for any city. */
  cityId: string;
  interests: readonly string[];
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
}>;

export const BLANK_PUSH: PushDraft = {
  kind: "event",
  joinCode: "",
  cityId: "",
  interests: [],
  titleAr: "",
  titleEn: "",
  bodyAr: "",
  bodyEn: "",
};

export type PushCheck =
  | Readonly<{ ok: true; body: GroupPushBody }>
  | Readonly<{
      ok: false;
      /** Each refused field (`body.ar`, `joinCode`) with the reasons, as the messages that say them. */
      problems: ReadonlyMap<string, readonly MessageKey[]>;
    }>;

/** Whether the admin has typed anything yet: a blank form shows no refusals. */
export const isBlankPush = (draft: PushDraft): boolean =>
  [draft.joinCode, draft.titleAr, draft.titleEn, draft.bodyAr, draft.bodyEn].every(
    (text) => text.trim() === "",
  );

function audienceOf(draft: PushDraft): unknown {
  return draft.kind === "event"
    ? { kind: "event", joinCode: draft.joinCode.trim() }
    : {
        kind: "promo",
        cityId: draft.cityId === "" ? null : draft.cityId,
        interests: draft.interests,
      };
}

/**
 * The same checks the API makes, so the form says what is wrong before anything is sent: the audience's shape, then the
 * text's rules (`checkGroupPushText`, the promotional push's template rules and the name rule). Success carries the body
 * as it will be sent, with the text cleaned.
 */
export function checkPush(draft: PushDraft): PushCheck {
  const problems = new Map<string, MessageKey[]>();
  const add = (field: string, key: MessageKey) =>
    problems.set(field, [...(problems.get(field) ?? []), key]);
  const audience = groupPushAudienceSchema.safeParse(audienceOf(draft));
  if (!audience.success) add("joinCode", "hq.push.needCode");
  const text = checkGroupPushText({
    title: { ar: draft.titleAr, en: draft.titleEn },
    body: { ar: draft.bodyAr, en: draft.bodyEn },
  });
  if (!text.ok) {
    for (const issue of text.issues) add(issue.path, GROUP_PUSH_ISSUE_KEYS[issue.message]);
  }
  if (!audience.success || !text.ok) return { ok: false, problems };
  return { ok: true, body: { audience: audience.data, ...text.text } };
}

/** What a push says, without whom it goes to. */
export type SavedPush = Pick<PushDraft, "titleAr" | "titleEn" | "bodyAr" | "bodyEn">;

/** The saved promotional push, as a new one's starting text (the slot the promotional push is edited in). */
export function savedPushText(templates: readonly MessageTemplateAdmin[]): SavedPush | undefined {
  const slot = templates.find((row) => row.key === "promo_push");
  if (slot?.title == null) {
    return undefined;
  }
  const [title, body] = [asWritten(slot.title), asWritten(slot.body)];
  return { titleAr: title.ar, titleEn: title.en, bodyAr: body.ar, bodyEn: body.en };
}
