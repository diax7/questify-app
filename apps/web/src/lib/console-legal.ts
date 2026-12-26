import {
  HELP_ID,
  fillLegalPlaces,
  helpAdminListSchema,
  helpAdminSchema,
  helpDocSchema,
  legalAdminListSchema,
  legalPublishSchema,
  legalTextSchema,
  openLegalPlaces,
  type HelpAdmin,
  type HelpDoc,
  type Language,
  type LayoutList,
  type LegalAdminList,
  type LegalDocumentId,
  type LegalPublish,
  type LegalText,
  type MessageKey,
} from "@questify/shared";
import type { Change } from "#src/components/organizer/use-change.ts";
import { checked, type Checked } from "#src/lib/console-catalog.ts";
import { isRecord } from "#src/lib/is-record.ts";

/** The console's legal documents and help articles (T-707, FR-1781, FR-1782). */
export const LEGAL_API = "/v1/admin/legal";
export const HELP_API = "/v1/admin/help";

/** The documents a player accepts, then the documents an organizer accepts, in the order the page lists them. */
export const PLAYER_DOCUMENTS = ["terms_of_use", "privacy_policy", "community_guidelines"] as const;
export const ORGANIZER_DOCUMENTS = [
  "organizer_terms",
  "organizer_dpa",
  "organizer_content_rules",
] as const;

export const versionsPath = (document: LegalDocumentId): string =>
  `${LEGAL_API}/${document}/versions`;
export const publicTextPath = (document: LegalDocumentId): string => `/v1/legal/${document}`;

export type LegalDocuments = LegalAdminList["documents"];

/** Each reader answers undefined when the body is not the expected shape, so a changed API shows the error state. */
export function readLegal(body: unknown): LegalDocuments | undefined {
  const parsed = legalAdminListSchema.safeParse(body);
  return parsed.success ? parsed.data.documents : undefined;
}
export function readHelp(body: unknown): HelpAdmin[] | undefined {
  const parsed = helpAdminListSchema.safeParse(body);
  return parsed.success ? parsed.data.articles : undefined;
}
/** The article as the API answers a save, as a list of one. */
export function readSavedHelp(body: unknown): HelpAdmin[] | undefined {
  const article = typeof body === "object" && body !== null ? Reflect.get(body, "article") : null;
  const parsed = helpAdminSchema.safeParse(article);
  return parsed.success ? [parsed.data] : undefined;
}
export function readPublicText(body: unknown): LegalText | undefined {
  const parsed = legalTextSchema.safeParse(body);
  return parsed.success ? parsed.data : undefined;
}

// ---------------------------------------------------------------- what is wrong with a text

const OTHER_DIGITS = /[٠-٩۰-۹]/;
const ARABIC = /\p{Script=Arabic}/u;

/**
 * Why the API would not take a text, in the words for it (`adminText` and its neighbours in `@questify/shared`). `text` is
 * one the rules refuse, so what is left when nothing else is found are signs nobody sees: they come along with a paste.
 */
function whyRefused(text: string, language: Language): MessageKey {
  if (text.trim() === "") {
    return "console.messages.issue.required";
  }
  if (OTHER_DIGITS.test(text)) {
    return "hq.text.digits";
  }
  return ARABIC.test(text) === (language === "ar")
    ? "hq.text.signs"
    : "console.messages.issue.language";
}

// ---------------------------------------------------------------- publishing a version

export type PublishDraft = Readonly<{ version: string; ar: string; en: string; note: string }>;

/** The next version to suggest: the in-force version with its last number raised ("0.1" becomes "0.2", "3" becomes "4"). */
export function nextVersion(current: string): string {
  const parts = current.split(".");
  const last = Number(parts.at(-1) ?? "0");
  return [...parts.slice(0, -1), String(last + 1)].join(".");
}

export const publishDraftOf = (current: string): PublishDraft => ({
  version: nextVersion(current),
  ar: "",
  en: "",
  note: "",
});

/** The one place the API fills in itself when it publishes a text (`completeLegal`), so nobody has to. */
const FILLED = { DELETION_PAGE_URL: "" };

/** What a text still leaves open, by the names that stand in it ("CR_NUMBER"): it is not published before they are filled. */
export const openIn = (text: string): string[] => openLegalPlaces(fillLegalPlaces(text, FILLED));

/** The places the API found open in a text it was sent (422 `details.missing`), should its rules ever be stricter. */
export function missingIn(body: unknown): string[] {
  const details = isRecord(body) && isRecord(body["details"]) ? body["details"] : {};
  const missing = details["missing"];
  return Array.isArray(missing) ? missing.filter((name) => typeof name === "string") : [];
}

type Fault = Readonly<{ key: MessageKey; names: readonly string[] }>;
/** What is wrong with a version: a field with its words, or with the names a text leaves open. */
export type PublishFaults = Readonly<Partial<Record<keyof PublishDraft, Fault>>>;

/** What keeps one text of a version from being published; null when nothing does. */
function textFault(text: string, language: Language, refused: boolean): Fault | null {
  if (refused) {
    return { key: whyRefused(text, language), names: [] };
  }
  const names = openIn(text);
  return names.length === 0 ? null : { key: "hq.legal.open", names };
}

export function checkPublish(
  draft: PublishDraft,
): Readonly<{ ok: true; doc: LegalPublish }> | Readonly<{ ok: false; faults: PublishFaults }> {
  const note = draft.note.trim();
  const result = checked(legalPublishSchema, {
    version: draft.version.trim(),
    text: { ar: draft.ar, en: draft.en },
    ...(note === "" ? {} : { note }),
  });
  const refused = result.ok ? new Set<string>() : result.fields;
  const found: readonly (readonly [keyof PublishDraft, Fault | null])[] = [
    ["version", refused.has("version") ? { key: "hq.legal.versionWrong", names: [] } : null],
    ["ar", textFault(draft.ar, "ar", refused.has("text.ar"))],
    ["en", textFault(draft.en, "en", refused.has("text.en"))],
    ["note", refused.has("note") ? { key: "hq.text.signs", names: [] } : null],
  ];
  const faults = Object.fromEntries(found.filter(([, fault]) => fault !== null)) as PublishFaults;
  return result.ok && Object.keys(faults).length === 0
    ? { ok: true, doc: result.doc }
    : { ok: false, faults };
}

// ---------------------------------------------------------------- help articles

export type HelpDraft = Readonly<{
  questionAr: string;
  questionEn: string;
  answerAr: string;
  answerEn: string;
}>;

export const BLANK_HELP: HelpDraft = { questionAr: "", questionEn: "", answerAr: "", answerEn: "" };

export const helpDraftOf = ({ question, answer }: HelpAdmin): HelpDraft => ({
  questionAr: question.ar,
  questionEn: question.en,
  answerAr: answer.ar,
  answerEn: answer.en,
});

type HelpPlace = Pick<HelpDoc, "position" | "published" | "group">;

/**
 * Where an article stands, whether people see it, and its topic (null for none). A new one goes last and is shown. The
 * topic is undefined with a server that does not know topics yet: it is not asked for then, and not sent.
 */
export function placeOf(article: HelpAdmin | null, rows: readonly HelpAdmin[]): HelpPlace {
  if (article !== null) {
    const { position, published, group } = article;
    return { position, published, group };
  }
  const last = Math.max(0, ...rows.map(({ position }) => position));
  const knows = rows.every(({ group }) => group !== undefined);
  return { position: last + 1, published: true, group: knows ? null : undefined };
}

/** What the API takes: the texts typed, with the place of the article, whether people see it, and its topic. */
export const checkHelp = (
  draft: HelpDraft,
  { position, published, group }: HelpPlace,
): Checked<HelpDoc> =>
  checked(helpDocSchema, {
    question: { ar: draft.questionAr, en: draft.questionEn },
    answer: { ar: draft.answerAr, en: draft.answerEn },
    position,
    published,
    ...(group === undefined ? {} : { group }),
  });

const HELP_TEXTS = [
  { field: "questionAr", path: "question.ar", language: "ar", with: "answerAr" },
  { field: "answerAr", path: "answer.ar", language: "ar", with: "questionAr" },
  { field: "questionEn", path: "question.en", language: "en", with: "answerEn" },
  { field: "answerEn", path: "answer.en", language: "en", with: "questionEn" },
] as const;

const blank = (text: string): boolean => text.trim() === "";

/**
 * What is wrong with an article, by field. One language is enough, but it needs both its question and its answer; an
 * article with nothing in it asks for the question in the page's language.
 */
export function helpFaults(
  draft: HelpDraft,
  refused: ReadonlySet<string>,
  language: Language,
): Readonly<Partial<Record<keyof HelpDraft, MessageKey>>> {
  const faults: Partial<Record<keyof HelpDraft, MessageKey>> = {};
  for (const text of HELP_TEXTS) {
    const alone = blank(draft[text.with]);
    if (blank(draft[text.field])) {
      if (!alone) {
        faults[text.field] = "console.messages.issue.required";
      }
    } else if (refused.has(text.path) && !alone) {
      // An answer alone is refused for the question it is missing: that is said under the question.
      faults[text.field] = whyRefused(draft[text.field], text.language);
    }
  }
  if (Object.values(draft).every(blank)) {
    faults[language === "ar" ? "questionAr" : "questionEn"] = "console.messages.issue.required";
  }
  return faults;
}

export function isHelpDirty(row: HelpAdmin | null, draft: HelpDraft): boolean {
  const same = row === null ? BLANK_HELP : helpDraftOf(row);
  return HELP_TEXTS.some(({ field }) => same[field] !== draft[field].trim());
}

/**
 * The name an article has in the address of the help page: made from its English question, or of `mark` (letters and
 * numbers nobody else has) when there is none to make it from. Never one of `rows`.
 */
export function helpIdOf(
  draft: HelpDraft,
  rows: readonly Pick<HelpAdmin, "id">[],
  mark: string,
): string {
  const words = draft.questionEn
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^[^a-z]+/, "")
    .slice(0, 48)
    .replace(/-+$/, "");
  const name = HELP_ID.test(words) ? words : `article-${mark}`;
  const taken = new Set(rows.map(({ id }) => id));
  let id = name;
  for (let n = 2; taken.has(id); n += 1) {
    id = `${name}-${n}`;
  }
  return id;
}

/** What the form of an article holds: its texts, its topic, and for a new one whether people see it. */
export type HelpForm = Readonly<{ draft: HelpDraft }> & Pick<HelpPlace, "published" | "group">;

/**
 * What saving an article sends, once `now` says how things stand: its texts, and its topic where this form changed it.
 * Its place, and whether people see it, are the list's, so they stay as they are by now. Null while a text is not right.
 */
export function articleCall(
  now: readonly HelpAdmin[],
  id: string,
  opened: HelpAdmin | null,
  { draft, published, group }: HelpForm,
): Change | null {
  const stands = placeOf(now.find((row) => row.id === id) ?? opened, now);
  const doc = checkHelp(draft, {
    position: stands.position,
    published: opened === null ? published : stands.published,
    group: group === opened?.group ? stands.group : group,
  });
  return doc.ok ? { method: "PUT", path: `${HELP_API}/${id}`, payload: doc.doc } : null;
}

/** The articles as the page arranges them: their order, and the ones nobody sees yet. */
export function helpList(rows: readonly HelpAdmin[]): LayoutList<string> {
  const placed = rows.toSorted((a, b) => a.position - b.position);
  return {
    order: placed.map(({ id }) => id),
    hidden: placed.filter(({ published }) => !published).map(({ id }) => id),
  };
}

export const sameList = (one: LayoutList<string>, other: LayoutList<string>): boolean =>
  one.order.join() === other.order.join() &&
  one.hidden.toSorted().join() === other.hidden.toSorted().join();

/**
 * What to send for an arrangement made here, `from` the one it began with `to` the one it became, from the articles as
 * they stand by now: the articles whose place changed, or that were shown or hidden, and no other. What a colleague did
 * meanwhile stays: the texts, what was shown or hidden elsewhere, and the order as long as none was made here. An article
 * this page did not know of goes last.
 */
export function arrangeCalls(
  rows: readonly HelpAdmin[],
  from: LayoutList<string>,
  to: LayoutList<string>,
): Change[] {
  const moved = from.order.join() !== to.order.join();
  const now = helpList(rows).order;
  const order = moved
    ? [...to.order.filter((id) => now.includes(id)), ...now.filter((id) => !to.order.includes(id))]
    : now;
  return order.flatMap((id, at) => {
    const row = rows.find((one) => one.id === id);
    if (row === undefined) {
      return [];
    }
    const { question, answer } = row;
    const hidden = to.hidden.includes(id);
    const position = moved ? at + 1 : row.position;
    const published = from.hidden.includes(id) === hidden ? row.published : !hidden;
    return row.position === position && row.published === published
      ? []
      : [
          {
            method: "PUT",
            path: `${HELP_API}/${id}`,
            payload: { question, answer, position, published },
          },
        ];
  });
}
