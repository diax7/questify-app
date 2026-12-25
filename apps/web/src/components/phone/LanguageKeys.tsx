import type { Language } from "@questify/shared";
import styles from "#src/components/phone/phone.module.css";
import { LANGUAGE_NAMES } from "#src/lib/language.ts";
import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";

/** One letter each, as on a keyboard's language key; a screen reader hears the whole name after it. */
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
          aria-pressed={value === spoken}
          onClick={() => choose(spoken)}
        >
          {LETTERS[spoken]} <ScreenReaderOnly>{LANGUAGE_NAMES[spoken]}</ScreenReaderOnly>
        </button>
      ))}
    </div>
  );
}
