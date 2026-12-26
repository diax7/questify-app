import { describe, expect, it } from "vitest";
import {
  consentFaults,
  emailFault,
  organizerFault,
  passwordFault,
} from "#src/lib/entrance-faults.ts";
import { translatorFor } from "#src/lib/language.ts";

const [en, ar] = [translatorFor("en"), translatorFor("ar")];
const typed = (fields: Readonly<Record<string, string>>): FormData => {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  return form;
};

describe("a field of signing in or up that is empty or wrong", () => {
  it("says so in the page's language, by the name of the field", () => {
    expect(emailFault(typed({}), ar)).toEqual({ email: "أدخل بريدًا إلكترونيًا صحيحًا" });
    expect(emailFault(typed({ email: "sara" }), en)).toEqual({ email: "Enter a valid email" });
    expect(passwordFault(typed({}), en)).toEqual({ password: "Enter your password" });
    expect(organizerFault(typed({ organizerName: " a " }), en)).toEqual({
      organizerName: "Write the organizer's name",
    });
    expect(consentFaults(typed({ terms: "3" }), ["terms", "dpa"], en)).toEqual({
      dpa: "Agree to continue",
    });
  });

  it("says nothing of one that is in order", () => {
    expect(emailFault(typed({ email: " sara@lantern.test " }), en)).toEqual({});
    expect(passwordFault(typed({ password: " " }), en)).toEqual({});
    expect(organizerFault(typed({ organizerName: "Palm" }), en)).toEqual({});
    expect(consentFaults(typed({ terms: "3" }), ["terms"], en)).toEqual({});
  });
});
