import {
  JOIN_FIELD_KINDS,
  labelsRefused,
  type JoinFieldKind,
  type JoinOption,
} from "@questify/shared";
import type { JoinField, JoinSetup } from "#src/lib/joining.ts";
import { newItem, type Item, type Words } from "#src/lib/quest-config.ts";

/** At most this many questions an event, and letters in one (API.md, T-212). */
export const MOST_QUESTIONS = 5;
export const QUESTION_LENGTH = 60;

/** A question as its form holds it. Only an organizer's own one has words and a list of answers. */
export type QuestionTyped = Readonly<{
  kind: JoinFieldKind;
  ar: string;
  en: string;
  /** The answer is chosen from a list. */
  listed: boolean;
  choices: readonly Item[];
  required: boolean;
}>;

/** What can be wrong in it: its words, or one of its choices. */
export type QuestionPart = "words" | `choice:${string}`;

/** The kinds a new question can have: each named one once, the organizer's own always. */
export const kindsLeft = (fields: readonly JoinField[]): readonly JoinFieldKind[] =>
  JOIN_FIELD_KINDS.filter(
    (kind) => kind === "custom" || fields.every((field) => field.kind !== kind),
  );

const blank = (text: string | null | undefined): boolean => (text ?? "").trim() === "";

/** Only the languages that were written. */
const written = (ar: string | null | undefined, en: string | null | undefined): Words => ({
  ...(blank(ar) ? {} : { ar: ar as string }),
  ...(blank(en) ? {} : { en: en as string }),
});

/** What the form of a new question opens with. */
export const newQuestion = (kind: JoinFieldKind): QuestionTyped => ({
  kind,
  ar: "",
  en: "",
  listed: false,
  choices: [newItem(), newItem()],
  required: false,
});

/** What the form of a question that is there opens with. */
export const questionTyped = ({ kind, label, options, required }: JoinField): QuestionTyped => ({
  ...newQuestion(kind),
  ar: label.ar ?? "",
  en: label.en ?? "",
  required,
  ...(options === null
    ? {}
    : { listed: true, choices: options.map(({ id, ar, en }) => ({ id, text: written(ar, en) })) }),
});

const trimmed = (text: string | undefined): string | null => (text?.trim() ?? "") || null;

/** The choices the server would refuse, by its own rule: one without words, or with those of a choice before it. */
export function wrongChoices(choices: readonly Item[]): ReadonlyMap<string, "empty" | "same"> {
  const wrong = new Map<string, "empty" | "same">();
  const before: JoinOption[] = [];
  for (const { id, text } of choices) {
    const choice = { id, ar: trimmed(text.ar), en: trimmed(text.en) };
    if (labelsRefused(choice.ar, choice.en, before)) {
      wrong.set(id, choice.ar === null && choice.en === null ? "empty" : "same");
    }
    before.push(choice);
  }
  return wrong;
}

/** What keeps it from being saved: no words in either language, or a choice that cannot stay as it is. */
export function questionProblems({
  kind,
  ar,
  en,
  listed,
  choices,
}: QuestionTyped): readonly QuestionPart[] {
  if (kind !== "custom") {
    return [];
  }
  const wrong = listed ? [...wrongChoices(choices).keys()] : [];
  return [
    ...(blank(ar) && blank(en) ? (["words"] as const) : []),
    ...wrong.map((id) => `choice:${id}` as const),
  ];
}

type Asked = Readonly<{
  id?: string;
  kind: JoinFieldKind;
  label?: Words;
  options?: readonly (Words & Readonly<{ id?: string }>)[] | null;
  required: boolean;
}>;

/** A question that stays as it is. */
const kept = ({ id, kind, label, options, required }: JoinField): Asked => ({
  id,
  kind,
  required,
  ...(kind === "custom"
    ? {
        label: written(label.ar, label.en),
        options: options?.map(({ id: own, ar, en }) => ({ id: own, ...written(ar, en) })) ?? null,
      }
    : {}),
});

/** A question as it was typed. A choice keeps its id only when the server gave it that one. */
function asTyped(typed: QuestionTyped, saved: JoinField | null): Asked {
  const known = new Set(saved?.options?.map(({ id }) => id));
  return {
    ...(saved === null ? {} : { id: saved.id }),
    kind: typed.kind,
    required: typed.required,
    ...(typed.kind === "custom"
      ? {
          label: written(typed.ar, typed.en),
          options: typed.listed
            ? typed.choices.map(({ id, text }) => ({
                ...(known.has(id) ? { id } : {}),
                ...written(text.ar, text.en),
              }))
            : null,
        }
      : {}),
  };
}

type Questions = Pick<JoinSetup, "version" | "fields">;

/** The list as `PUT …/join/fields` takes it: all of it, against the version it was read in. */
const bodyOf = ({ version }: Questions, fields: readonly Asked[]) => ({ version, fields });

/** The list with this one as it was typed: in the place of the saved one, or at the end. */
export const withQuestion = (setup: Questions, saved: JoinField | null, typed: QuestionTyped) =>
  bodyOf(
    setup,
    saved === null
      ? [...setup.fields.map(kept), asTyped(typed, null)]
      : setup.fields.map((field) => (field.id === saved.id ? asTyped(typed, saved) : kept(field))),
  );

/** The list with the question a full name comes from; nobody has to answer it unless the organizer says so. */
export const withFullName = (setup: Questions) =>
  bodyOf(setup, [...setup.fields.map(kept), { kind: "full_name", required: false }]);

export const withoutQuestion = (setup: Questions, id: string) =>
  bodyOf(setup, setup.fields.filter((field) => field.id !== id).map(kept));

/** The list with one of them a place further up (-1) or down (+1). */
export function movedQuestion(setup: Questions, id: string, step: -1 | 1) {
  const at = setup.fields.findIndex((field) => field.id === id);
  const others = setup.fields.filter((field) => field.id !== id);
  const to = Math.max(0, at + step);
  const moved = setup.fields.slice(at, at + 1);
  return bodyOf(setup, [...others.slice(0, to), ...moved, ...others.slice(to)].map(kept));
}
