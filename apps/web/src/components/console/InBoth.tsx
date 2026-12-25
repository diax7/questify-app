import { formatNumber, type Language } from "@questify/shared";
import type { ComponentProps, KeyboardEvent } from "react";
import styles from "#src/components/console/console.module.css";
import { directionOf, otherLanguage, translatorFor } from "#src/lib/language.ts";
import { Field, FieldGroup, Input, Textarea } from "#src/ui/Field.tsx";

/** One text in both languages. */
export type Both = Readonly<Record<Language, string>>;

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

/** A name has no lines of its own: the key that would start one sends the form, as in a field of one line. */
const sends = (pressed: KeyboardEvent<HTMLTextAreaElement>): void => {
  if (pressed.key === "Enter" && !pressed.nativeEvent.isComposing) {
    pressed.preventDefault();
    pressed.currentTarget.form?.requestSubmit();
  }
};

type Typed = Readonly<{ typed: (text: string) => void }>;

/** A name that goes on to the next line where it is longer than its field, which grows with it from two lines up. */
const LongName = ({ typed, ...props }: Omit<ComponentProps<"textarea">, "onChange"> & Typed) => (
  <Textarea
    {...props}
    rows={2}
    className={styles.grows}
    onKeyDown={sends}
    onChange={({ target }) => typed(target.value.replaceAll(/\s*\n\s*/g, " "))}
  />
);

/**
 * One text in both languages side by side, the page's own first; each is written in the direction of its language. Every
 * name of the console's catalog and quests is one of these.
 */
export function InBoth({
  language,
  labels,
  value,
  errors = {},
  limit,
  lines,
  grows = false,
  busy,
  change,
}: Readonly<{
  language: Language;
  labels: Both;
  value: Both;
  /** What is wrong with it, under the language it is about. */
  errors?: Readonly<Partial<Record<Language, string | undefined>>>;
  limit: number;
  /** For a text that runs over several lines: how many show at once. */
  lines?: number;
  /** For a name that is a sentence: the two stand under each other, each as high as what is in it. */
  grows?: boolean;
  busy: boolean;
  change: (value: Both) => void;
}>) {
  const box = (code: Language) => {
    const common = {
      dir: directionOf(code),
      lang: code,
      maxLength: limit,
      value: value[code],
      readOnly: busy,
    };
    const typed = (text: string) => change({ ...value, [code]: text });
    return (
      <Field key={code} label={labels[code]} error={errors[code]}>
        {grows ? (
          <LongName {...common} typed={typed} />
        ) : lines === undefined ? (
          <Input {...common} autoComplete="off" onChange={({ target }) => typed(target.value)} />
        ) : (
          <Textarea {...common} rows={lines} onChange={({ target }) => typed(target.value)} />
        )}
      </Field>
    );
  };
  return (
    <FieldGroup layout={grows ? "stack" : "columns"}>
      {box(language)}
      {box(otherLanguage(language))}
    </FieldGroup>
  );
}
