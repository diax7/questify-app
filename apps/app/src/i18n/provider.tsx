import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_TERMS,
  MESSAGES,
  NO_EVENT_TEXTS,
  createTranslator,
  type EventTerms,
  type EventTexts,
  type Language,
} from "@questify/shared";
import { Directed } from "#src/i18n/Directed.tsx";
import { decideBoot, isRtl, languageOfLayout } from "#src/i18n/language.ts";
import {
  applyDirectionForNextLaunch,
  deviceLocales,
  layoutIsRtl,
  restartApp,
} from "#src/i18n/native.ts";
import {
  loadRestartNote,
  loadStoredLanguage,
  saveLanguage,
  saveRestartNote,
} from "#src/i18n/preference.ts";
import { useOverrides } from "#src/i18n/useOverrides.ts";
import { withEventWords, withWords, type Translate } from "#src/i18n/words.ts";
import { goOnFromLastRun } from "#src/platform/run.ts";

export type I18n = Readonly<{
  language: Language;
  rtl: boolean;
  t: Translate;
  /** Saves the choice and restarts the app so the layout direction changes everywhere (Q-079). */
  switchLanguage: (next: Language) => Promise<void>;
}>;

const I18nContext = createContext<I18n | null>(null);

/**
 * Everything below speaks one language and runs in its direction. A phone already starts in that direction; the browser
 * needs it here, at the root, or `start` stays on the left in Arabic.
 */
export function LanguageRoot({ value, children }: Readonly<{ value: I18n; children: ReactNode }>) {
  return (
    <I18nContext.Provider value={value}>
      <Directed direction={value.rtl ? "rtl" : "ltr"} style={FILL}>
        {children}
      </Directed>
    </I18nContext.Provider>
  );
}

const FILL = { flex: 1 } as const;

/** The language, the translator and the switch. Rendered above everything that shows text. */
export function I18nProvider({
  children,
  onReady,
}: {
  children: ReactNode;
  /** Called once the language is known and no restart is pending, so the splash screen can go. */
  onReady?: () => void;
}) {
  const [language, setLanguage] = useState<Language | null>(null);

  useEffect(() => {
    let active = true;
    const finish = (chosen: Language): void => {
      if (active) {
        setLanguage(chosen);
        onReady?.();
      }
    };
    void (async () => {
      try {
        // Two reads of the phone's storage that do not depend on each other, on the way to the first screen.
        const [stored, restartTriedFor] = await Promise.all([
          loadStoredLanguage(AsyncStorage),
          loadRestartNote(AsyncStorage),
        ]);
        const decision = decideBoot({
          stored,
          device: deviceLocales(),
          layoutIsRtl: layoutIsRtl(),
          restartTriedFor,
        });
        if (decision.needsRestart) {
          await saveRestartNote(AsyncStorage, decision.language);
          applyDirectionForNextLaunch(decision.language);
          await restartApp();
          return;
        }
        // Keep the note when the phone would not switch, so the next launch does not try (and restart) again.
        if (!decision.fellBack) {
          if (restartTriedFor) goOnFromLastRun();
          await saveRestartNote(AsyncStorage, "");
        }
        finish(decision.language);
      } catch {
        // Anything that fails here must not leave the player on the splash screen: carry on in the language that
        // fits the layout the app started with.
        finish(languageOfLayout(layoutIsRtl()));
      }
    })();
    return () => {
      active = false;
    };
  }, [onReady]);

  const switchLanguage = useCallback(async (next: Language) => {
    await saveLanguage(AsyncStorage, next);
    await saveRestartNote(AsyncStorage, next);
    applyDirectionForNextLaunch(next);
    await restartApp();
  }, []);

  // A network read before an RTL restart would consume the first install on the wrong side of that restart.
  const overrides = useOverrides(language !== null);
  const value = useMemo<I18n | null>(() => {
    if (language === null) {
      return null;
    }
    const translate = createTranslator(MESSAGES, overrides);
    // Outside an event the words for quests, categories, players and operators are Questify's own (FR-941, FR-942);
    // `TermsScope` swaps in an event's.
    return {
      language,
      rtl: isRtl(language),
      t: withWords((key, params) => translate(key, language, params), DEFAULT_TERMS, language),
      switchLanguage,
    };
  }, [language, overrides, switchLanguage]);

  if (value === null) {
    return null;
  }
  return <LanguageRoot value={value}>{children}</LanguageRoot>;
}

export function useI18n(): I18n {
  const value = useContext(I18nContext);
  if (value === null) {
    throw new Error("useI18n must be used inside I18nProvider.");
  }
  return value;
}

/**
 * Inside an event, the translator fills the event's words for quests, categories, players and operators (FR-941, FR-942)
 * into every text that names them, so a screen never passes them and never shows Questify's default by mistake. The labels
 * the event renamed (FR-1843) show instead of Questify's text, in the language they were written for.
 */
export function TermsScope({
  terms,
  texts = NO_EVENT_TEXTS,
  children,
}: Readonly<{ terms: EventTerms; texts?: EventTexts; children: ReactNode }>) {
  const parent = useI18n();
  const value = useMemo<I18n>(
    () => ({ ...parent, t: withEventWords(parent.t, terms, texts, parent.language) }),
    [parent, terms, texts],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
