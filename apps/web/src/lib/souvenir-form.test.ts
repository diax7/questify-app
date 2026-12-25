import { souvenirBodySchema, type SouvenirList, type SouvenirRule } from "@questify/shared";
import { describe, expect, it } from "vitest";
import {
  SOUVENIR_FRAMES,
  readSouvenirs,
  sentBy,
  souvenirBody,
  souvenirProblems,
  souvenirTyped,
  souvenirVisual,
  stillWaiting,
  type SouvenirTyped,
} from "#src/lib/souvenir-form.ts";

const STAGE = "0d3f1f8e-6a51-4a3b-9a60-0d6f6d7c1b11";
const typed = (change: Partial<SouvenirTyped> = {}): SouvenirTyped => ({
  ...souvenirTyped(null),
  nameAr: " فانوس الدرب ",
  nameEn: "Trail lantern",
  ...change,
});
const rule = (change: Partial<SouvenirRule>): SouvenirRule => ({
  id: "b99fb99f-4444-4444-a444-444444444444",
  item: {
    id: "souvenir-1",
    kind: "frame",
    name: { ar: "إطار", en: "Frame" },
    visualKey: "frame-07",
  },
  audience: "joined",
  categoryId: null,
  rankFrom: null,
  rankTo: null,
  status: "draft",
  targetCount: 0,
  targetIds: [],
  granted: 0,
  waitingForResults: false,
  ...change,
});

describe("the form of a souvenir", () => {
  it("opens as a frame for everyone who joined", () => {
    expect(souvenirTyped(null)).toEqual({
      kind: "frame",
      nameAr: "",
      nameEn: "",
      frame: "frame-01",
      audience: "joined",
      stage: "",
      from: "1",
      to: "3",
    });
  });

  it("opens with what a draft has", () => {
    const saved = rule({ audience: "rank", rankFrom: 4, rankTo: 20 });
    expect(souvenirTyped(saved)).toMatchObject({ frame: "frame-07", from: "4", to: "20" });
    expect(souvenirTyped(rule({ audience: "category", categoryId: STAGE })).stage).toBe(STAGE);
  });

  it("opens a name that was written once with the other language empty", () => {
    const item = { ...rule({}).item, name: { ar: "إطار", en: "إطار" } };
    expect(souvenirTyped(rule({ item }))).toMatchObject({ nameAr: "إطار", nameEn: "" });
  });

  it("wants a name in one of the languages, and places that exist", () => {
    expect(souvenirProblems(typed())).toEqual([]);
    expect(souvenirProblems(typed({ nameEn: " " }))).toEqual([]);
    expect(souvenirProblems(typed({ nameAr: "" }))).toEqual([]);
    expect(souvenirProblems(typed({ nameAr: "", nameEn: " " }))).toEqual(["name"]);
    expect(souvenirProblems(typed({ audience: "rank", from: "5", to: "3" }))).toEqual(["ranks"]);
    expect(souvenirProblems(typed({ audience: "rank", to: "101" }))).toEqual(["ranks"]);
    expect(souvenirProblems(typed({ audience: "joined", from: "x" }))).toEqual([]);
  });
});

describe("what is saved", () => {
  it("is taken by the API for every kind and every audience", () => {
    for (const kind of ["frame", "title", "character"] as const) {
      for (const audience of ["joined", "category", "all", "rank"] as const) {
        const body = souvenirBody(typed({ kind, audience, stage: STAGE }));
        expect(souvenirBodySchema.safeParse(body).error).toBeUndefined();
      }
    }
  });

  it("holds only what belongs to the choice, without spaces around the names", () => {
    expect(souvenirBody(typed({ kind: "title", audience: "joined", stage: STAGE }))).toEqual({
      kind: "title",
      name: { ar: "فانوس الدرب", en: "Trail lantern" },
      visualKey: null,
      audience: "joined",
      categoryId: null,
      rankFrom: null,
      rankTo: null,
    });
    expect(souvenirBody(typed({ nameEn: " " })).name).toEqual({
      ar: "فانوس الدرب",
      en: "فانوس الدرب",
    });
    expect(souvenirBody(typed({ audience: "rank", from: "4", to: "20" }))).toMatchObject({
      rankFrom: 4,
      rankTo: 20,
    });
  });

  it("gives every kind its picture", () => {
    expect(souvenirVisual(typed({ frame: "frame-09" }))).toBe("frame-09");
    expect(souvenirVisual(typed({ kind: "character" }))).toBe("chest");
    expect(souvenirVisual(typed({ kind: "title" }))).toBeNull();
    expect(SOUVENIR_FRAMES).toHaveLength(14);
  });
});

const list = (due: number, failed = 0): SouvenirList => ({
  rules: [],
  archived: false,
  due,
  scanning: 0,
  failed,
});

describe("what waits to be sent", () => {
  it("is not what is on its way right now", () => {
    expect(stillWaiting(list(3), 0)).toBe(0);
    expect(stillWaiting(list(3), 5)).toBe(3);
    expect(stillWaiting(list(0), 5)).toBe(0);
  });

  it("is everything once something has failed", () => {
    expect(stillWaiting(list(3, 1), 0)).toBe(3);
  });

  it("is counted from the answer to a press", () => {
    expect(sentBy({ ...list(0), granted: 12, skipped: 1 })).toBe(12);
    expect(sentBy(undefined)).toBe(0);
    expect(readSouvenirs(list(2))?.due).toBe(2);
    expect(readSouvenirs({ rules: "x" })).toBeUndefined();
  });
});
