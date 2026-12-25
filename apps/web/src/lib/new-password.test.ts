import { describe, expect, it } from "vitest";
import { translatorFor } from "#src/lib/language.ts";
import { PASSWORD_LEAST, passwordErrors, refusedPassword } from "#src/lib/new-password.ts";

const en = translatorFor("en");
const right = "lantern-trail-26";

/** A refusal as the API sends it. */
const refusal = (code: string, details: Readonly<Record<string, unknown>> = {}) => ({
  code,
  message: { ar: "رفض", en: "Refused" },
  details,
});

describe("what the page says about a new password before it is sent", () => {
  it("lets a long enough one go that was typed twice the same", () => {
    expect(passwordErrors(right, right, en)).toBeNull();
    const shortest = "x".repeat(PASSWORD_LEAST);
    expect(passwordErrors(shortest, shortest, en)).toBeNull();
  });

  it("says under the first field that it is too short, whatever the second one holds", () => {
    const short = "x".repeat(PASSWORD_LEAST - 1);
    expect(passwordErrors(short, "other", en)).toEqual({ password: en("staff.weak.tooShort") });
    expect(passwordErrors("", "", en)).toEqual({ password: en("staff.weak.tooShort") });
  });

  it("says under the second field that the two are not the same", () => {
    expect(passwordErrors(right, `${right}7`, en)).toEqual({
      confirm: en("staff.passwordsDiffer"),
    });
  });

  it("counts characters as the API does, not halves of one", () => {
    const lanterns = "🏮".repeat(PASSWORD_LEAST - 1);
    expect(passwordErrors(lanterns, lanterns, en)).toEqual({
      password: en("staff.weak.tooShort"),
    });
  });
});

describe("what the API has against a new password", () => {
  it.each(["en", "ar"] as const)(
    "goes under the first field, in the reader's words (%s)",
    (language) => {
      const t = translatorFor(language);
      const leaked = refusal("weak_password", { reason: "breached" });
      expect(refusedPassword(leaked, language, t)).toEqual({ password: t("staff.weak.breached") });
    },
  );

  it("is nothing for a refusal about something else", () => {
    expect(refusedPassword(refusal("current_password_wrong"), "en", en)).toBeNull();
    expect(refusedPassword(null, "en", en)).toBeNull();
  });
});
