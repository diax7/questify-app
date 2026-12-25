import type { Language } from "@questify/shared";
import styles from "#src/components/phone/phone.module.css";
import { LANGUAGE_NAMES } from "#src/lib/language.ts";

/** One letter each, as on a keyboard's language key; the whole name is what a screen reader hears. */
const LETTERS: Readonly<Record<Language, string>> = { ar: "ع", en: "EN" };

/** The language of something shown inside a page, whatever the page's own is: the live phone, the event's report. */
export function LanguageKeys({
  label,
  value,
  choose,
}: Readonly<{ label: string; value: Language; choose: (language: Language) => void }>) {
  return (
    <div className={styles.languages} role="group" aria-label={label}>
      {(["en", "ar"] as const).map((spoken) => (
        <button
          key={spoken}
          type="button"
          lang={spoken}
          aria-label={LANGUAGE_NAMES[spoken]}
          aria-pressed={value === spoken}
          onClick={() => choose(spoken)}
        >
          {LETTERS[spoken]}
        </button>
      ))}
    </div>
  );
}
