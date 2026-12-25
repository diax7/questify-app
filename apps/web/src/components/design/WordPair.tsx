"use client";

import { TERM_MAX, type MessageKey, type PreviewPlace } from "@questify/shared";
import { useDesign } from "#src/components/design/DesignDraft.tsx";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { FORMS, withTermForm, type WordKey } from "#src/lib/terms.ts";
import { onlyIn, pairLabels } from "#src/lib/two-languages.ts";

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

/** One form of one of the event's words, in both languages; a word that is empty altogether is Questify's own. */
function FormPair({ word, form }: Readonly<{ word: WordKey; form: (typeof FORMS)[number] }>) {
  const { language, draft, fault, change } = useDesign();
  const t = useTranslator(language);
  const { ar, en } = draft.terms[word];
  const texts = { ar: ar[form], en: en[form] };
  const field = fault?.part === "terms" ? fault.field : undefined;
  const wrong =
    field?.word === word && field.form === form
      ? t("design.wordInvalid", { max: TERM_MAX })
      : undefined;
  return (
    <TwoLanguages
      language={language}
      labels={pairLabels(t, t(`design.form.${form}`))}
      texts={texts}
      {...(onlyIn(texts) === "none" || field === undefined
        ? { error: wrong }
        : { errors: { [field.language]: wrong } })}
      limit={TERM_MAX}
      change={(lang, text) =>
        change(
          ({ terms }) => ({ terms: withTermForm(terms, { word, language: lang, form }, text) }),
          SEEN_ON[word],
        )
      }
    />
  );
}

/** One of the event's words: what one of it is called, and more of it. */
export const WordPair = ({ word }: Readonly<{ word: WordKey }>) =>
  FORMS.map((form) => <FormPair key={form} word={word} form={form} />);
