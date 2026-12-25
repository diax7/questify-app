"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useId, useRef, type ComponentProps, type FocusEvent, type ReactNode } from "react";
import { FaultText } from "#src/components/FieldFault.tsx";
import styles from "#src/components/organizer/two-languages.module.css";
import { directionOf, isolate, otherLanguage, translatorFor } from "#src/lib/language.ts";
import { onlyIn, type Texts } from "#src/lib/two-languages.ts";
import { Field, FieldGroup, Input, Textarea } from "#src/ui/Field.tsx";
import { Icon } from "#src/ui/Icon.tsx";

type Written = Omit<ComponentProps<"textarea"> & ComponentProps<"input">, "onChange" | "ref"> &
  Readonly<{ write: (text: string) => void }>;

/** A name has no lines of its own: the key that would start one sends the form, as in a field of one line. */
const LongName = ({ write, ...props }: Written) => (
  <Textarea
    {...props}
    rows={2}
    className={styles.grows}
    onKeyDown={(pressed) => {
      if (pressed.key === "Enter" && !pressed.nativeEvent.isComposing) {
        pressed.preventDefault();
        pressed.currentTarget.form?.requestSubmit();
      }
    }}
    onChange={({ target }) => write(target.value.replaceAll(/\s*\n\s*/g, " "))}
  />
);

/** The field itself: one line, `rows` of them, or a name that goes on to the next line and grows with it. */
function Box({
  rows,
  write,
  ...props
}: Omit<Written, "rows"> & Readonly<{ rows: number | "grow" | undefined }>) {
  if (rows === "grow") {
    return <LongName {...props} write={write} />;
  }
  return rows === undefined ? (
    <Input {...props} onChange={({ target }) => write(target.value)} />
  ) : (
    <Textarea {...props} rows={rows} onChange={({ target }) => write(target.value)} />
  );
}

/** The quiet mark at an empty field: the one language the text is written in. */
const Only = ({ language, written }: Readonly<{ language: Language; written: Language }>) => (
  <>
    <Icon name="globe" />
    <span>{translatorFor(language)(`studio.pair.only.${written}`)}</span>
  </>
);

/** What an empty field shows: the words of the other language, or what stands there while neither is written. */
const standsIn = (texts: Texts, written: Language | null, own: string | undefined) =>
  written === null ? own : isolate(texts[written]);

/** The field of one of the two languages; `written` is the other one, when only that is written. */
function Half({
  id,
  language,
  lang,
  label,
  info,
  error,
  texts,
  written,
  own,
  counted,
  ...box
}: Omit<ComponentProps<typeof Box>, "lang" | "id"> &
  Readonly<{
    id: string | undefined;
    language: Language;
    lang: Language;
    label: string;
    info: ReactNode;
    error: string | undefined;
    texts: Texts;
    written: Language | null;
    own: Texts | undefined;
    counted: number | undefined;
  }>) {
  const count = (most: number) =>
    translatorFor(language)("announcements.page.counter", {
      count: formatNumber(Array.from(texts[lang]).length, language),
      max: formatNumber(most, language),
    });
  return (
    <Field
      {...(id === undefined ? {} : { id })}
      label={label}
      info={info}
      mark={written === null ? undefined : <Only language={language} written={written} />}
      help={counted === undefined || written !== null ? undefined : count(counted)}
      error={error}
    >
      <Box
        {...box}
        lang={lang}
        dir={directionOf(lang)}
        autoComplete="off"
        value={texts[lang]}
        placeholder={standsIn(texts, written, own?.[lang])}
      />
    </Field>
  );
}

/**
 * One text in both languages (ADR-898), side by side where there is room, the page's own first; every text for players is
 * written with this. Each field reads in the direction of its language. One of the two is enough: the empty one shows the
 * other's words, as the players of its language will see them, and a quiet mark says so. When neither is written, one
 * sentence stands under the pair; anything else that is wrong stands under the field it is about.
 */
export function TwoLanguages({
  language,
  id,
  labels,
  info,
  texts,
  own,
  error,
  errors,
  limit,
  counts = false,
  rows,
  disabled,
  readOnly,
  needsBoth = false,
  change,
  leave,
}: Readonly<{
  language: Language;
  /** A fixed id for the first field, when other code puts the focus there. */
  id?: string;
  labels: Texts;
  /** An `InfoTip` beside the first label. */
  info?: ReactNode;
  texts: Texts;
  /** What players see while neither is written, where that is allowed: it stands in the empty fields. */
  own?: Texts | undefined;
  /** What is wrong with the text: with neither written it is the pair's own sentence that is said. */
  error?: string | undefined;
  /** What is wrong with one of the two, under it. */
  errors?: Readonly<Partial<Record<Language, string | undefined>>>;
  /** The most characters of each. */
  limit: number;
  /** For a message that is sent once: says how many characters of the limit are used, and lets more be typed. */
  counts?: boolean;
  /** Lines of a longer text; "grow" for a name that is a sentence; left out for one line. */
  rows?: number | "grow";
  disabled?: boolean;
  readOnly?: boolean;
  /** For the few texts Questify keeps in both languages always: nothing is marked and nothing stands in. */
  needsBoth?: boolean;
  change: (language: Language, text: string) => void;
  /** Called with the blur when the focus leaves the pair, not when it goes from one of the two to the other. */
  leave?: (blur: FocusEvent) => void;
}>) {
  const pair = useRef<HTMLDivElement>(null);
  const says = useId();
  const t = translatorFor(language);
  const only = needsBoth ? null : onlyIn(texts);
  const neither = error !== undefined && only === "none";
  const first = { id, info, error: neither ? undefined : error };
  return (
    <div ref={pair} className={styles.pair}>
      <FieldGroup layout={rows === "grow" ? "stack" : "columns"}>
        {[language, otherLanguage(language)].map((lang) => (
          <Half
            key={lang}
            {...(lang === language ? first : { id: undefined, info: undefined, error: undefined })}
            {...(errors?.[lang] === undefined ? {} : { error: errors[lang] })}
            language={language}
            lang={lang}
            label={labels[lang]}
            texts={texts}
            written={only === otherLanguage(lang) ? only : null}
            own={own}
            maxLength={counts ? undefined : limit}
            counted={counts ? limit : undefined}
            rows={rows}
            disabled={disabled}
            readOnly={readOnly}
            {...(neither ? { "aria-invalid": true, "aria-describedby": says } : {})}
            write={(text) => change(lang, text)}
            onBlur={(blur) => {
              if (!pair.current?.contains(blur.relatedTarget)) {
                leave?.(blur);
              }
            }}
          />
        ))}
      </FieldGroup>
      {neither ? <FaultText id={says}>{t("studio.pair.neither")}</FaultText> : null}
    </div>
  );
}
