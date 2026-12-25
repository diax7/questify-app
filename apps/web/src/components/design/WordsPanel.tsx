"use client";

import {
  EVENT_TEXT_KEYS,
  EVENT_TEXT_MAX,
  type EventTextKey,
  type Language,
} from "@questify/shared";
import { useEffect } from "react";
import { useBarPlaces } from "#src/components/design/BarOrder.tsx";
import { useDesign } from "#src/components/design/DesignDraft.tsx";
import { WORD_NAMES, WordPair } from "#src/components/design/WordPair.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { BAR_NAMES } from "#src/lib/design-draft.ts";
import { focusFieldIn } from "#src/lib/focus-field.ts";
import { directionOf, translatorFor } from "#src/lib/language.ts";
import { WORDS } from "#src/lib/terms.ts";
import { withText } from "#src/lib/texts-editor.ts";
import { Field, FieldGroup, Input } from "#src/ui/Field.tsx";

/** The names an event may change: the ones in the app's bar, in the bar's order, and the ones that only head a page. */
export function useNames(): Readonly<Record<"bar" | "pages", readonly EventTextKey[]>> {
  const bar = useBarPlaces().map((place) => BAR_NAMES[place]);
  return { bar, pages: EVENT_TEXT_KEYS.filter((name) => !bar.includes(name)) };
}

/** One of these names in one language. Left empty it is Questify's own, which stands in the empty box. */
function Name({ name, spoken }: Readonly<{ name: EventTextKey; spoken: Language }>) {
  const { language, draft, fault, change } = useDesign();
  const t = useTranslator(language);
  const wrong =
    fault?.part === "texts" && fault.field.key === name && fault.field.language === spoken;
  return (
    <Field
      label={t(name)}
      error={
        wrong
          ? t("texts.invalid", { name: t(name), language: t(`texts.language.${spoken}`) })
          : undefined
      }
    >
      <Input
        lang={spoken}
        dir={directionOf(spoken)}
        maxLength={EVENT_TEXT_MAX}
        value={draft.texts[spoken][name]}
        placeholder={translatorFor(spoken, draft.terms)(name)}
        onChange={({ target }) =>
          change(({ texts }) => ({ texts: withText(texts, spoken, name, target.value) }), {
            screen: name === "nav.ranking" ? "ranking" : "home",
          })
        }
      />
    </Field>
  );
}

/** The place of the points' names in the page's address: the Look page leads there from their coin. */
export const POINTS = "points";

/** Whoever came for the names of the points writes in the first of them at once. */
function useWayToPoints(): void {
  useEffect(() => {
    if (window.location.hash === `#${POINTS}`) {
      focusFieldIn(() => document.getElementById(POINTS));
    }
  }, []);
}

/**
 * What the app calls things: the names in its bar and over its pages (FR-1843), then the event's own words (FR-942), first
 * what its points are called. In one language at a time, the one the live phone speaks.
 */
export function WordsPanel() {
  const { language, phone } = useDesign();
  const t = useTranslator(language);
  const { bar, pages } = useNames();
  const spoken = phone.language;
  useWayToPoints();
  const boxes = (names: readonly EventTextKey[]) =>
    names.map((name) => <Name key={name} name={name} spoken={spoken} />);
  return (
    <>
      <FieldGroup legend={t("design.barNames")} layout="columns">
        {boxes(bar)}
      </FieldGroup>
      <FieldGroup legend={t("design.pages")} layout="columns">
        {boxes(pages)}
      </FieldGroup>
      <FieldGroup legend={t("terms.title")}>
        {WORDS.map((word) => (
          <div key={word} id={word === "currency" ? POINTS : undefined}>
            <FieldGroup legend={t(WORD_NAMES[word])}>
              <WordPair word={word} spoken={spoken} />
            </FieldGroup>
          </div>
        ))}
      </FieldGroup>
    </>
  );
}
