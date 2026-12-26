"use client";

import {
  EVENT_TEXT_KEYS,
  EVENT_TEXT_MAX,
  type EventTextKey,
  type PreviewPlace,
} from "@questify/shared";
import { useEffect } from "react";
import { useBarPlaces } from "#src/components/design/BarOrder.tsx";
import { useDesign } from "#src/components/design/DesignDraft.tsx";
import { WORD_NAMES, WordPair } from "#src/components/design/WordPair.tsx";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { BAR_NAMES, ownName } from "#src/lib/design-draft.ts";
import { focusFieldIn } from "#src/lib/focus-field.ts";
import { WORDS } from "#src/lib/terms.ts";
import { withText } from "#src/lib/texts-editor.ts";
import { pairLabels } from "#src/lib/two-languages.ts";
import { FieldGroup } from "#src/ui/Field.tsx";

/** The names an event may change: the ones in the app's bar, in the bar's order, and the ones that only head a page. */
export function useNames(): Readonly<Record<"bar" | "pages", readonly EventTextKey[]>> {
  const bar = useBarPlaces().map((place) => BAR_NAMES[place]);
  return { bar, pages: EVENT_TEXT_KEYS.filter((name) => !bar.includes(name)) };
}

/** The page a name belongs to where that is not in the bar; the others stand there under every screen. */
const PAGE_OF: Readonly<Partial<Record<EventTextKey, PreviewPlace>>> = {
  "nav.ranking": { screen: "ranking" },
};

/** One of these names in both languages. Left empty it is Questify's own, which stands in the empty fields. */
function Name({ name }: Readonly<{ name: EventTextKey }>) {
  const { language, draft, fault, change } = useDesign();
  const t = useTranslator(language);
  const wrong = fault?.part === "texts" && fault.field.key === name ? fault.field.language : null;
  const { ar, en } = draft.texts;
  return (
    <TwoLanguages
      language={language}
      labels={pairLabels(t, t(name))}
      texts={{ ar: ar[name], en: en[name] }}
      own={{ ar: ownName(draft, "ar", name), en: ownName(draft, "en", name) }}
      {...(wrong === null
        ? {}
        : {
            errors: {
              [wrong]: t("texts.invalid", {
                name: t(name),
                language: t(`texts.language.${wrong}`),
              }),
            },
          })}
      limit={EVENT_TEXT_MAX}
      change={(lang, text) =>
        change(
          ({ texts }) => ({ texts: withText(texts, lang, name, text) }),
          PAGE_OF[name] ?? { screen: "home" },
        )
      }
    />
  );
}

/** Several of them, one under the other. */
const Names = ({ names }: Readonly<{ names: readonly EventTextKey[] }>) =>
  names.map((name) => <Name key={name} name={name} />);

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
 * what its points are called.
 */
export function WordsPanel() {
  const { language } = useDesign();
  const t = useTranslator(language);
  const { bar, pages } = useNames();
  useWayToPoints();
  return (
    <>
      <FieldGroup legend={t("design.barNames")}>
        <Names names={bar} />
      </FieldGroup>
      <FieldGroup legend={t("design.pages")}>
        <Names names={pages} />
      </FieldGroup>
      <FieldGroup legend={t("terms.title")}>
        {WORDS.map((word) => (
          <div key={word} id={word === "currency" ? POINTS : undefined}>
            <FieldGroup legend={t(WORD_NAMES[word])}>
              <WordPair word={word} />
            </FieldGroup>
          </div>
        ))}
      </FieldGroup>
    </>
  );
}
