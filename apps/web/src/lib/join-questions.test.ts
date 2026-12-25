import { describe, expect, it } from "vitest";
import {
  kindsLeft,
  movedQuestion,
  newQuestion,
  questionProblems,
  questionTyped,
  withFullName,
  withQuestion,
  withoutQuestion,
  wrongChoices,
} from "#src/lib/join-questions.ts";
import type { JoinField } from "#src/lib/joining.ts";

const NAME: JoinField = {
  id: "f1",
  kind: "full_name",
  label: { ar: null, en: null },
  required: true,
  options: null,
};
const WING: JoinField = {
  id: "f2",
  kind: "custom",
  label: { ar: "القسم", en: null },
  required: false,
  options: null,
};
const SECTION: JoinField = {
  id: "f3",
  kind: "custom",
  label: { ar: null, en: "Section" },
  required: true,
  options: [
    { id: "women", ar: "نساء", en: "Women" },
    { id: "men", ar: null, en: "Men" },
  ],
};
const SETUP = { version: 7, fields: [NAME, WING, SECTION] };

const SENT_NAME = { id: "f1", kind: "full_name", required: true };
const SENT_WING = {
  id: "f2",
  kind: "custom",
  label: { ar: "القسم" },
  options: null,
  required: false,
};
const SENT_SECTION = {
  id: "f3",
  kind: "custom",
  label: { en: "Section" },
  options: [
    { id: "women", ar: "نساء", en: "Women" },
    { id: "men", en: "Men" },
  ],
  required: true,
};

describe("the questions of joining", () => {
  it("offers each named kind once and the organizer's own always", () => {
    expect(kindsLeft([])).toEqual([
      "full_name",
      "company",
      "job_title",
      "department",
      "ticket_number",
      "custom",
    ]);
    expect(kindsLeft(SETUP.fields)).not.toContain("full_name");
    expect(kindsLeft(SETUP.fields)).toContain("custom");
  });

  it("opens a saved question as it is, and a new one empty with two choices waiting", () => {
    expect(questionTyped(SECTION)).toEqual({
      kind: "custom",
      ar: "",
      en: "Section",
      listed: true,
      choices: [
        { id: "women", text: { ar: "نساء", en: "Women" } },
        { id: "men", text: { en: "Men" } },
      ],
      required: true,
    });
    const made = newQuestion("company");
    expect(made).toMatchObject({ kind: "company", ar: "", en: "", listed: false, required: false });
    expect(made.choices).toHaveLength(2);
  });

  it("wants words in one language for the organizer's own question and for each of its choices", () => {
    expect(questionProblems(newQuestion("company"))).toEqual([]);
    const own = { ...newQuestion("custom"), choices: [{ id: "a", text: { en: " " } }] };
    expect(questionProblems(own)).toEqual(["words"]);
    expect(questionProblems({ ...own, ar: " ", en: "Wing" })).toEqual([]);
    expect(questionProblems({ ...own, en: "Wing", listed: true })).toEqual(["choice:a"]);
    expect(questionProblems(questionTyped(SECTION))).toEqual([]);
  });

  it("marks a choice that has the words of one before it, in either language, as the server does", () => {
    const choices = [
      { id: "a", text: { ar: "الشرقية", en: "East" } },
      { id: "b", text: { en: " east " } },
      { id: "c", text: { en: " " } },
      { id: "d", text: { ar: "الشرقية", en: "West" } },
      { id: "e", text: { ar: "الغربية" } },
    ];
    expect([...wrongChoices(choices)]).toEqual([
      ["b", "same"],
      ["c", "empty"],
      ["d", "same"],
    ]);
    const typed = { ...newQuestion("custom"), en: "Wing", listed: true, choices };
    expect(questionProblems(typed)).toEqual(["choice:b", "choice:c", "choice:d"]);
    expect(questionProblems({ ...typed, listed: false })).toEqual([]);
  });
});

describe("the list as it is saved", () => {
  it("puts a new question at the end, without an id, and leaves the others as they are", () => {
    const typed = { ...newQuestion("company"), required: true };
    expect(withQuestion(SETUP, null, typed)).toEqual({
      version: 7,
      fields: [SENT_NAME, SENT_WING, SENT_SECTION, { kind: "company", required: true }],
    });
  });

  it("changes one in its place: a choice the server knows keeps its id, a new one has none", () => {
    const typed = questionTyped(SECTION);
    const more = [...typed.choices, { id: "made-here", text: { ar: "أطفال" } }];
    const { fields } = withQuestion(SETUP, SECTION, { ...typed, en: " Hall ", choices: more });
    expect(fields).toEqual([
      SENT_NAME,
      SENT_WING,
      {
        ...SENT_SECTION,
        label: { en: " Hall " },
        options: [...SENT_SECTION.options, { ar: "أطفال" }],
      },
    ]);
    const free = withQuestion(SETUP, SECTION, { ...typed, listed: false });
    expect(free.fields[2]).toMatchObject({ id: "f3", options: null });
  });

  it("adds the full name for nobody to have to answer", () => {
    expect(withFullName({ version: 1, fields: [WING] })).toEqual({
      version: 1,
      fields: [SENT_WING, { kind: "full_name", required: false }],
    });
  });

  it("takes one out, and moves one up and down but never out of the list", () => {
    expect(withoutQuestion(SETUP, "f2").fields).toEqual([SENT_NAME, SENT_SECTION]);
    expect(movedQuestion(SETUP, "f2", -1).fields).toEqual([SENT_WING, SENT_NAME, SENT_SECTION]);
    expect(movedQuestion(SETUP, "f2", 1).fields).toEqual([SENT_NAME, SENT_SECTION, SENT_WING]);
    expect(movedQuestion(SETUP, "gone", 1).fields).toEqual([SENT_NAME, SENT_WING, SENT_SECTION]);
  });
});
