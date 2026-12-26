import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import type { MessageKey } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { translatorFor } from "#src/lib/language.ts";

/**
 * A question whose button takes something away is red and starts on Cancel, on every page: `tone: "danger"` of
 * `useConfirmation`. What can be switched on again is not harmful ("Turn off").
 */
const SRC = join(import.meta.dirname, "..");
const HARMFUL = /^(Ban|Delete|End|Reject|Remove|Revoke|Stop|Suspend|Withdraw)\b/;

/** The harmful words of a file that stand on a button which is not red, from a question's title to what it runs. */
function greenHarm(source: string): readonly string[] {
  const questions = source.matchAll(/\btitle:(?:(?!\btitle:|\brun[:,(])[\s\S])*?\brun[:,(]/g);
  return [...questions].flatMap(([question]) => {
    const key = /\bconfirmLabel: t\(\s*"([\w.]+)"/.exec(question)?.[1];
    const says = key === undefined ? "" : translatorFor("en")(key as MessageKey);
    return HARMFUL.test(says) && !question.includes('tone: "danger"') ? [says] : [];
  });
}

const asks = (tone: string) =>
  `ask({ title: t("a"), body, confirmLabel: t("liveOps.removeGo"),${tone} run: go });`;

describe("a question before something harmful", () => {
  it("tells a red button from a green one", () => {
    expect(greenHarm(asks(""))).toEqual(["Remove"]);
    expect(greenHarm(asks(' tone: "danger",'))).toEqual([]);
  });

  it("has a red button everywhere", () => {
    const green = readdirSync(SRC, { withFileTypes: true, recursive: true })
      .filter((entry) => entry.isFile() && /(?<!\.test)\.tsx?$/.test(entry.name))
      .map((entry) => join(entry.parentPath, entry.name))
      .flatMap((path) =>
        greenHarm(readFileSync(path, "utf8")).map((says) => `${relative(SRC, path)}: ${says}`),
      );
    expect(green, 'Say `tone: "danger"` in the question.').toEqual([]);
  });
});
