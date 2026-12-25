import { describe, expect, it } from "vitest";
import { pointAtMissing, pointedText, refusalAmong, refusalOf } from "#src/join/pointed.ts";

const NAME = {
  ar: "لا يمكن استخدام هذا الاسم. أدخل اسمًا آخر.",
  en: "That name can't be used. Enter another name.",
};
const FILL = "Fill in this field to join.";

describe("the pointed join field", () => {
  it("says the API's words under the field it refused, never the fixed fill-in line", () => {
    const refusal = refusalOf({ kind: "invalid_answers", field: "f1", problem: NAME });
    expect(refusal).toEqual({ pointed: { field: "f1", problem: NAME }, problem: null });
    expect(pointedText(refusal.pointed, "f1", "en", FILL)).toBe(NAME.en);
    expect(pointedText(refusal.pointed, "f1", "ar", FILL)).toBe(NAME.ar);
    expect(pointedText(refusal.pointed, "f2", "en", FILL)).toBeUndefined();
  });

  it("says fill in for a field the app found empty, and puts a refusal naming no field on the Problem line", () => {
    expect(pointedText(pointAtMissing("f1"), "f1", "en", FILL)).toBe(FILL);
    expect(pointAtMissing(undefined)).toBeUndefined();
    expect(refusalOf({ kind: "invalid_answers", field: null, problem: NAME })).toEqual({
      pointed: undefined,
      problem: NAME,
    });
  });

  it("puts the words on the Problem line when the card has no such field", () => {
    const opening = refusalOf({ kind: "invalid_answers", field: "f9", problem: NAME });
    expect(refusalAmong(opening, ["f1", "f2"])).toEqual({ pointed: undefined, problem: NAME });
    expect(refusalAmong(opening, ["f9"])).toEqual(opening);
    expect(refusalAmong({ pointed: pointAtMissing("f9"), problem: null }, ["f1"])).toEqual({
      pointed: undefined,
      problem: null,
    });
    expect(refusalAmong({ pointed: undefined, problem: NAME }, [])).toEqual({
      pointed: undefined,
      problem: NAME,
    });
  });
});
