import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EmailField } from "#src/components/EmailField.tsx";
import {
  NewPasswordFields,
  errorsOf,
  newPasswordFaults,
} from "#src/components/NewPasswordFields.tsx";
import { translatorFor } from "#src/lib/language.ts";

const t = translatorFor("en");
/** What the first box says of itself: whether it is wrong, and by what it is described. */
const boxIn = (html: string) => {
  const [box = ""] = /<input[^>]*>/u.exec(html) ?? [];
  return {
    wrong: box.includes('aria-invalid="true"'),
    by: /aria-describedby="([^"]*)"/u.exec(box)?.[1],
  };
};

const email = (error?: string, problemId?: string) =>
  renderToStaticMarkup(
    createElement(EmailField, { language: "en", disabled: false, error, problemId }),
  );
/** What is wrong with two typed passwords. */
const typed = (password: string, again: string) => {
  const form = new FormData();
  form.append("newPassword", password);
  form.append("confirmPassword", again);
  return newPasswordFaults(form, t);
};

describe("the email of signing in", () => {
  it("is marked, and described by its own line and by what the API said", () => {
    expect(boxIn(email())).toEqual({ wrong: false, by: undefined });
    expect(boxIn(email("Enter a valid email", "said"))).toEqual({
      wrong: true,
      by: "field-email-error said",
    });
    expect(email("Enter a valid email")).toMatch(
      /<p id="field-email-error"[^>]*role="alert"[^>]*>Enter a valid email</u,
    );
  });
});

describe("a new password", () => {
  it("has its fault under the field it is about, one at a time", () => {
    expect(typed("", "")).toEqual({ newPassword: "Too short: use at least 10 characters." });
    expect(typed("palmgate47", "")).toEqual({
      confirmPassword: "The two passwords don't match.",
    });
    expect(typed("palmgate47", "palmgate47")).toEqual({});
    expect(errorsOf(typed("palmgate47", "x"))).toEqual({
      confirm: "The two passwords don't match.",
    });
    const html = renderToStaticMarkup(
      createElement(NewPasswordFields, {
        language: "en",
        disabled: false,
        errors: errorsOf(typed("", "")),
      }),
    );
    expect(boxIn(html)).toEqual({ wrong: true, by: "field-newPassword-error" });
  });
});
