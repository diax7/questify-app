import type { Language, MessageTemplateAdmin } from "@questify/shared";
import { mail, type Half, type LinkFor, type MailContent } from "#src/auth/email/shell";
import type { Reader } from "#src/auth/email/templates";

const OPT_OUT = "{optOutUrl}";
/** The words of the stop link when an admin's line holds nothing but the link. */
const STOP = { ar: "إيقاف العروض", en: "Stop offers" } as const;

/** The words around the opt-out link, as the link's own words. */
const labelOf = (stop: string, language: Language): string =>
  stop
    .replaceAll(OPT_OUT, " ")
    .replaceAll(/\s+/g, " ")
    .replace(/\s*:?\s*$/, "")
    .trim() || STOP[language];

/**
 * The promotional email an admin wrote in the console (`promo_email`, FR-1780): each line of its body as a paragraph and
 * the line that holds the opt-out link as the quiet second link, which is there whatever the text says (FR-1114). No
 * sender reads this template yet (T-706c); whoever adds one sends this.
 */
export function promoEmail(
  template: Readonly<{
    title: NonNullable<MessageTemplateAdmin["title"]>;
    body: MessageTemplateAdmin["body"];
  }>,
  input: Reader & Readonly<{ optOutFor: LinkFor }>,
): MailContent {
  const half = (language: Language): Half => {
    const lines = template.body[language].split("\n").filter((text) => text.trim() !== "");
    const stop = lines.filter((text) => text.includes(OPT_OUT)).join(" ");
    return {
      subject: template.title[language],
      lines: lines.filter((text) => !text.includes(OPT_OUT)),
      second: { label: labelOf(stop, language), url: input.optOutFor(language) },
    };
  };
  return mail({ lang: input.lang, ar: half("ar"), en: half("en") });
}
