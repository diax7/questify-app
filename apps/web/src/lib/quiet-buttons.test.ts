import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * A light button (`variant="quiet"`) is Cancel or Discard, beside a button with a box. An action of a row or a page is the
 * row's one visible button or a line of its `RowMenu`: a light one looks like text, and a harmful one like a harmless one
 * (OD-04, `docs/design/WEB_PARTS.md`). The older ones that remain are counted here. A page that is rebuilt has none; the
 * numbers only go down, and no file joins.
 */
const OLD_LIGHT_BUTTONS: Readonly<Record<string, number>> = {
  "components/CodeStep.tsx": 2,
  "components/HomeContentFields.tsx": 1,
  "components/SurveyResults.tsx": 1,
  "components/SurveyShare.tsx": 2,
};

const SRC = join(import.meta.dirname, "..");

/** The light buttons and links of a file whose words are not Cancel or Discard. */
function lightActions(source: string): number {
  const buttons = source.matchAll(
    /<(Button|ButtonLink)\b(?:[^>]|=>)*?variant="quiet"[\s\S]*?(?:<\/\1>|\/>)/g,
  );
  return [...buttons].filter(
    ([button]) => !/cancel|discard/i.test(button.replace(/onClick=\{[^}]*\}/g, "")),
  ).length;
}

function counts(): (readonly [file: string, found: number])[] {
  return readdirSync(SRC, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && /(?<!\.test)\.tsx$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))
    .map((path) => [relative(SRC, path), lightActions(readFileSync(path, "utf8"))] as const);
}

describe("light buttons", () => {
  it("tells Cancel and Discard from an action", () => {
    expect(
      lightActions(`<Button variant="quiet" onClick={close}>{t("common.cancel")}</Button>`),
    ).toBe(0);
    expect(
      lightActions(`<Button variant="quiet" onClick={() => ban(id)}>{t("flags.ban")}</Button>`),
    ).toBe(1);
  });

  it("are only Cancel and Discard: an action has a button of its own or a line in a RowMenu", () => {
    const more = counts().filter(([file, found]) => found > (OLD_LIGHT_BUTTONS[file] ?? 0));
    expect(more, "Give the row one visible button and put the rest into its RowMenu.").toEqual([]);
  });
});
