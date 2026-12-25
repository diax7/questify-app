import { DEFAULT_TERMS, readEventTerms, type EventTerms } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  checkTerms,
  fieldToMend,
  previewOf,
  refusedTermFieldOf,
  termFieldOf,
  termsBodyOf,
  termsToWrite,
  withCurrencyIcon,
  withTermForm,
} from "#src/lib/terms.ts";

const GEMS = { ar: { one: "جوهرة", many: "جواهر" }, en: { one: "gem", many: "gems" } };
const STUDENTS = { ar: { one: "طالب", many: "طلاب" }, en: { one: "student", many: "students" } };
const MISSIONS = {
  ar: { one: "مغامرة", many: "مغامرات" },
  en: { one: "mission", many: "missions" },
};
const EMPTY = { ar: { one: "", many: "" }, en: { one: " ", many: "" } };

const draft = (patch: Partial<EventTerms>): EventTerms => ({ ...DEFAULT_TERMS, ...patch });

describe("termsToWrite", () => {
  const NONE = { one: "", many: "" };

  it("opens Questify's own words empty, with the coin that was chosen", () => {
    const gem = termsToWrite(withCurrencyIcon(DEFAULT_TERMS, "gem"));
    expect(gem.currency).toStrictEqual({ icon: "gem", ar: NONE, en: NONE });
    expect(gem.quest).toStrictEqual({ ar: NONE, en: NONE });
    expect(termsBodyOf(gem)).toStrictEqual({ currency: { icon: "gem" } });
    expect(previewOf(gem)).toStrictEqual(withCurrencyIcon(DEFAULT_TERMS, "gem"));
  });

  it("lets a word renamed in one language stand in both, and opens it again in that one alone", () => {
    const one = { word: "quest", language: "en", form: "one" } as const;
    const typed = withTermForm(
      withTermForm(termsToWrite(DEFAULT_TERMS), one, "mission"),
      { ...one, form: "many" },
      "missions",
    );
    const checked = checkTerms(typed);
    expect(checked).toStrictEqual({
      ok: true,
      body: { quest: { ar: MISSIONS.en, en: MISSIONS.en } },
    });
    const stored = readEventTerms(checked.ok ? checked.body : null);
    expect(termsToWrite(stored).quest).toStrictEqual({ ar: NONE, en: MISSIONS.en });
  });

  it("keeps both languages of a word that has a name of its own in one and Questify's in the other", () => {
    const quest = { ar: DEFAULT_TERMS.quest.ar, en: MISSIONS.en };
    expect(termsToWrite(draft({ quest })).quest).toStrictEqual(quest);
  });
});

describe("termsBodyOf", () => {
  it("is empty for the defaults, so every word follows them", () => {
    expect(termsBodyOf(DEFAULT_TERMS)).toStrictEqual({});
  });

  it("carries the changed words and a changed icon, and leaves out an emptied word", () => {
    const body = termsBodyOf(
      draft({ currency: { icon: "gem", ...GEMS }, player: STUDENTS, operator: EMPTY }),
    );
    expect(body).toStrictEqual({ currency: { ...GEMS, icon: "gem" }, player: STUDENTS });
  });

  it("carries an icon on its own, and one changed form of a word", () => {
    expect(
      termsBodyOf(draft({ currency: { ...DEFAULT_TERMS.currency, icon: "leaf" } })),
    ).toStrictEqual({ currency: { icon: "leaf" } });
    const player = { ...DEFAULT_TERMS.player, en: { one: "player", many: "gamers" } };
    expect(termsBodyOf(draft({ player }))).toStrictEqual({ player });
  });
});

describe("the quest and category words", () => {
  it("are carried when renamed and left out when they are Questify's own", () => {
    expect(termsBodyOf(draft({ quest: MISSIONS }))).toStrictEqual({ quest: MISSIONS });
    expect(termsBodyOf(draft({ category: EMPTY }))).toStrictEqual({});
  });

  it("need each form in one language only, and name one that is in neither", () => {
    const quest = { ar: { one: "", many: "" }, en: MISSIONS.en };
    expect(checkTerms(draft({ quest }))).toStrictEqual({
      ok: true,
      body: { quest: { ar: MISSIONS.en, en: MISSIONS.en } },
    });
    const gap = { ar: { one: "مغامرة", many: " " }, en: { one: "mission", many: "" } };
    expect(checkTerms(draft({ quest: gap }))).toMatchObject({
      ok: false,
      field: { word: "quest", form: "many" },
    });
    expect(termFieldOf("category.ar.one")).toStrictEqual({
      word: "category",
      language: "ar",
      form: "one",
    });
  });
});

describe("checkTerms", () => {
  it("passes a full set", () => {
    expect(checkTerms(draft({ player: STUDENTS }))).toStrictEqual({
      ok: true,
      body: { player: STUDENTS },
    });
  });

  it("takes a form that is written in the other language only", () => {
    const player = { ar: STUDENTS.ar, en: { one: "student", many: "  " } };
    expect(checkTerms(draft({ player }))).toStrictEqual({
      ok: true,
      body: { player: { ar: STUDENTS.ar, en: { one: "student", many: STUDENTS.ar.many } } },
    });
  });

  it("names the field that is wrong, not the empty one that only holds its words", () => {
    const player = { ar: { one: "", many: "" }, en: { one: "player 7", many: "players" } };
    const field = { word: "player", language: "en", form: "one" } as const;
    expect(checkTerms(draft({ player }))).toStrictEqual({ ok: false, field });
    expect(fieldToMend(draft({ player }), { ...field, language: "ar" })).toEqual(field);
  });

  it("names a form with a digit", () => {
    const currency = { icon: "coin" as const, ar: { one: "نقطة٢", many: "نقاط" }, en: GEMS.en };
    expect(checkTerms(draft({ currency }))).toStrictEqual({
      ok: false,
      field: { word: "currency", language: "ar", form: "one" },
    });
  });
});

describe("termFieldOf", () => {
  it("reads a form's path and nothing else", () => {
    expect(termFieldOf("operator.ar.many")).toStrictEqual({
      word: "operator",
      language: "ar",
      form: "many",
    });
    for (const path of [
      "",
      "currency.icon",
      "player.en",
      "prize.ar.one",
      "player.fr.one",
      "player.en.one.x",
      7,
    ]) {
      expect(termFieldOf(path)).toBeUndefined();
    }
  });
});

describe("previewOf", () => {
  it("shows the words trimmed, and the default for an emptied or partly filled word", () => {
    const player = { ar: { one: " طالب ", many: "طلاب" }, en: STUDENTS.en };
    const operator = { ar: { one: "مضيف", many: "" }, en: { one: "host", many: "" } };
    expect(
      previewOf(draft({ player, operator, currency: { icon: "gem", ...EMPTY } })),
    ).toStrictEqual({
      currency: { ...DEFAULT_TERMS.currency, icon: "gem" },
      player: STUDENTS,
      operator: DEFAULT_TERMS.operator,
      quest: DEFAULT_TERMS.quest,
      category: DEFAULT_TERMS.category,
    });
  });

  it("shows a renamed quest and category, and the default for a partly filled one", () => {
    const category = { ar: { one: "مرحلة", many: "" }, en: { one: "stage", many: "" } };
    const shown = previewOf(draft({ quest: MISSIONS, category }));
    expect(shown.quest).toStrictEqual(MISSIONS);
    expect(shown.category).toStrictEqual(DEFAULT_TERMS.category);
  });
});

describe("withTermForm", () => {
  it("changes one form of one word and leaves the rest alone", () => {
    const field = { word: "player", language: "en", form: "many" } as const;
    const next = withTermForm(DEFAULT_TERMS, field, "guests");
    expect(next.player.en).toStrictEqual({ ...DEFAULT_TERMS.player.en, many: "guests" });
    expect(next.player.ar).toStrictEqual(DEFAULT_TERMS.player.ar);
    expect(next.quest).toBe(DEFAULT_TERMS.quest);
    expect(next.currency).toBe(DEFAULT_TERMS.currency);
    expect(DEFAULT_TERMS.player.en.many).not.toBe("guests");
  });

  it("changes an Arabic singular", () => {
    const field = { word: "category", language: "ar", form: "one" } as const;
    const next = withTermForm(DEFAULT_TERMS, field, "قسم");
    expect(next.category.ar.one).toBe("قسم");
    expect(next.category.ar.many).toBe(DEFAULT_TERMS.category.ar.many);
    expect(next.category.en).toBe(DEFAULT_TERMS.category.en);
  });
});

describe("withCurrencyIcon", () => {
  it("changes only the image", () => {
    const next = withCurrencyIcon(DEFAULT_TERMS, "gem");
    expect(next.currency).toStrictEqual({ ...DEFAULT_TERMS.currency, icon: "gem" });
    expect(next.player).toBe(DEFAULT_TERMS.player);
  });
});

describe("refusedTermFieldOf", () => {
  it("reads the named field of a refusal", () => {
    expect(refusedTermFieldOf({ details: { field: "quest.ar.many" } })).toStrictEqual({
      word: "quest",
      language: "ar",
      form: "many",
    });
  });

  it("names none for an answer without one", () => {
    expect(refusedTermFieldOf(undefined)).toBeUndefined();
    expect(refusedTermFieldOf({})).toBeUndefined();
    expect(refusedTermFieldOf({ details: { field: "player.fr.one" } })).toBeUndefined();
    expect(refusedTermFieldOf({ details: { field: 4 } })).toBeUndefined();
  });
});
