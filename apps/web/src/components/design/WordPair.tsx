"use client";

import { TERM_MAX, type Language, type MessageKey, type PreviewPlace } from "@questify/shared";
import { useDesign } from "#src/components/design/DesignDraft.tsx";
import styles from "#src/components/design/design.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { DesignFault } from "#src/lib/design-draft.ts";
import { directionOf } from "#src/lib/language.ts";
import { FORMS, withTermForm, type TermField, type WordKey } from "#src/lib/terms.ts";
import { Field, Input } from "#src/ui/Field.tsx";

/** What each of the event's words names, in Questify's own words. */
export const WORD_NAMES: Readonly<Record<WordKey, MessageKey>> = {
  currency: "design.currency",
  player: "terms.word.player",
  operator: "terms.word.operator",
  quest: "terms.word.quest",
  category: "terms.word.category",
};

/** Where in the app each word is seen first. The operator's is on no screen of a player's phone. */
const SEEN_ON: Readonly<Partial<Record<WordKey, PreviewPlace>>> = {
  currency: { screen: "home" },
  quest: { screen: "quests" },
  category: { screen: "quests" },
  player: { screen: "ranking" },
};

const isAt = (fault: DesignFault | null, { word, language, form }: TermField): boolean =>
  fault?.part === "terms" &&
  fault.field.word === word &&
  fault.field.language === language &&
  fault.field.form === form;

/** One of the event's words in one language: for one of it, and for more. */
export function WordPair({ word, spoken }: Readonly<{ word: WordKey; spoken: Language }>) {
  const { language, draft, fault, change } = useDesign();
  const t = useTranslator(language);
  return (
    <div className={styles.forms}>
      {FORMS.map((form) => {
        const field = { word, language: spoken, form };
        return (
          <Field
            key={form}
            label={t(`design.form.${form}`)}
            error={isAt(fault, field) ? t("design.wordInvalid", { max: TERM_MAX }) : undefined}
          >
            <Input
              lang={spoken}
              dir={directionOf(spoken)}
              maxLength={TERM_MAX}
              value={draft.terms[word][spoken][form]}
              onChange={({ target }) =>
                change(
                  ({ terms }) => ({ terms: withTermForm(terms, field, target.value) }),
                  SEEN_ON[word],
                )
              }
            />
          </Field>
        );
      })}
    </div>
  );
}
