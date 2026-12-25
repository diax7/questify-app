import { formatNumber, type Language } from "@questify/shared";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import { translatorFor } from "#src/lib/language.ts";
import { onlyIn, type Texts } from "#src/lib/two-languages.ts";

/** One text in both languages. */
export type Both = Texts;

/** What a check found wrong with one text in both languages; `wrong` names it as `name.ar`. */
export const bothWrong = (
  language: Language,
  wrong: ReadonlySet<string>,
  name: string,
  max: number,
): Readonly<Partial<Record<Language, string>>> =>
  Object.fromEntries(
    (["ar", "en"] as const)
      .filter((code) => wrong.has(`${name}.${code}`))
      .map((code) => [
        code,
        translatorFor(language)(`hq.both.wrong.${code}`, { max: formatNumber(max, language) }),
      ]),
  );

const heightOf = (grows: boolean, lines: number | undefined) =>
  grows ? { rows: "grow" as const } : lines === undefined ? {} : { rows: lines };

/** One text in both languages, as every page of the console has it: `TwoLanguages`, held as one value. */
export function InBoth({
  language,
  labels,
  value,
  errors = {},
  limit,
  lines,
  grows = false,
  needsBoth = false,
  busy,
  change,
}: Readonly<{
  language: Language;
  labels: Both;
  value: Both;
  /** What is wrong with it, under the language it is about; with neither written it is said once for the two. */
  errors?: Readonly<Partial<Record<Language, string | undefined>>>;
  limit: number;
  /** For a text that runs over several lines: how many show at once. */
  lines?: number;
  /** For a name that is a sentence: the two stand under each other, each as high as what is in it. */
  grows?: boolean;
  /** For the texts Questify keeps in both languages always: the legal ones, and the messages the product sends itself. */
  needsBoth?: boolean;
  busy: boolean;
  change: (value: Both) => void;
}>) {
  const neither = !needsBoth && onlyIn(value) === "none";
  return (
    <TwoLanguages
      language={language}
      labels={labels}
      texts={value}
      {...(neither ? { error: errors.ar ?? errors.en } : { errors })}
      limit={limit}
      {...heightOf(grows, lines)}
      needsBoth={needsBoth}
      readOnly={busy}
      change={(code, text) => change({ ...value, [code]: text })}
    />
  );
}
