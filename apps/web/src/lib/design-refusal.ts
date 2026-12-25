import type { Language, MessageKey } from "@questify/shared";
import type { DesignPart, DesignSaved } from "#src/lib/design-draft.ts";
import type { Translate } from "#src/lib/language.ts";
import { saysEnded } from "#src/lib/session-ended.ts";
import { describeProblem } from "#src/lib/sign-in-errors.ts";

/** The tab's name for a part that was not saved; the words have a sentence of their own. */
const PARTS: Readonly<Partial<Record<DesignPart, MessageKey>>> = {
  branding: "design.look",
  layout: "design.layout",
};

/**
 * What to say of a save that did not go through whole: the server's reason, and before it which part it is about when
 * others were kept. Null when the shell says it itself, because nobody is signed in any more.
 */
export function refusalText(
  { kept, refused }: DesignSaved,
  language: Language,
  t: Translate,
): string | null {
  const [first] = refused;
  if (first === undefined || saysEnded(first.result.status ?? 0, first.result.body)) {
    return null;
  }
  const { text } = describeProblem(first.result.body, language, t);
  if (Object.keys(kept).length === 0) {
    return text;
  }
  const tab = PARTS[first.part];
  const what =
    tab === undefined ? t("design.wordsFailed") : t("design.partFailed", { part: t(tab) });
  return `${what}. ${text}`;
}
