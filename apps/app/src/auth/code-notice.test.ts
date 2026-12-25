import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { MESSAGES } from "@questify/shared";
import { describe, expect, it } from "vitest";

/**
 * Where a player types a code that proves who they are: signing in, and the one step that changing the phone or email,
 * the devices and deleting the account share.
 */
const CODE_STEPS = ["app/sign-in.tsx", "src/account/CodeStep.tsx"];
const APP = join(import.meta.dirname, "..", "..");

/** The text of a file's `CodeStep` function, up to the next top-level function. */
function codeStepOf(file: string): string {
  const text = readFileSync(join(APP, file), "utf8");
  const start = text.indexOf("function CodeStep(");
  expect(start, `${file} has a CodeStep`).toBeGreaterThanOrEqual(0);
  const end = text.indexOf("\nfunction ", start + 1);
  return text.slice(start, end === -1 ? undefined : end);
}

describe("the notice under the code field (ASVS V6.6.1)", () => {
  it("tells the person in both languages never to share the code, because Questify never asks for it", () => {
    const notice = MESSAGES["signIn.codeNeverShare"];
    expect(notice.en).toBe("Never share this code. Questify will never ask you for it.");
    expect(notice.ar).toContain("لا تشارك رمزك مع أحد");
    expect(notice.ar).toContain("Questify");
    expect(notice.ar).toContain("أبدًا");
  });

  it.each(CODE_STEPS)("is shown on the code step of %s", (file) => {
    expect(codeStepOf(file)).toContain('t("signIn.codeNeverShare")');
  });

  it("covers every place that draws the boxes of a code", () => {
    const files = ["app", "src"].flatMap((folder) =>
      readdirSync(join(APP, folder), { recursive: true, encoding: "utf8" })
        .filter((name) => name.endsWith(".tsx"))
        .map((name) => `${folder}/${name}`),
    );
    const drawing = files.filter((file) =>
      readFileSync(join(APP, file), "utf8").includes("<CodeBoxes"),
    );
    expect(drawing.toSorted()).toEqual(CODE_STEPS);
  });
});
