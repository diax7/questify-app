"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useEffect, useRef, useState } from "react";
import { useChecked } from "#src/components/organizer/use-checked.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { Problems, Wrong } from "#src/lib/form-problems.ts";
import { focusFirst } from "#src/ui/focus-first.ts";
import { useToast } from "#src/ui/Toast.tsx";

/**
 * What is wrong with a form, field by field, and which of it is said already. `own` is what the form finds by the server's
 * own rules before anything is sent. `refusedAs` reads what the server refused all the same: it stands under its field
 * until something in the form changes or it is sent again. `show` is for after a send that did not go through.
 */
export function useProblems<Field extends string, Draft>(
  language: Language,
  draft: Draft,
  own: Problems<Field>,
  refusedAs: (body: unknown) => Problems<Field> | undefined,
) {
  const t = useTranslator(language);
  const { failed, again } = useToast();
  const checked = useChecked<Field>();
  const [refused, setRefused] = useState<Readonly<{ draft: Draft; problems: Problems<Field> }>>();
  const problems = refused?.draft === draft ? { ...refused.problems, ...own } : own;
  const latest = useRef(problems);
  useEffect(() => {
    latest.current = problems;
  });
  const textOf = ({ says, numbers = {} }: Wrong): string =>
    t(
      says,
      Object.fromEntries(
        Object.entries(numbers).map(([name, value]) => [name, formatNumber(value, language)]),
      ),
    );
  return {
    checked: {
      ...checked,
      /** The form is sent, once more perhaps: what was refused last time is over. */
      send: () => {
        again();
        setRefused(undefined);
        checked.send();
      },
    },
    /** Nothing here keeps the form from being sent. */
    right: Object.keys(own).length === 0,
    /** What is said under a field; `empty` while nothing is typed in it. */
    problem: (field: Field, empty = false): string | undefined => {
      const wrong = problems[field];
      return wrong === undefined || !checked.says(field, empty) ? undefined : textOf(wrong);
    },
    /**
     * The first field that is wrong takes the focus. What is wrong with something the form does not show just now is said
     * in the page's one message: no press goes unanswered.
     */
    show: (form: ParentNode): void =>
      focusFirst(form, () => {
        const [first] = Object.values<Wrong | undefined>(latest.current);
        if (first !== undefined) {
          failed(textOf(first));
        }
      }),
    /** The server refused it: null when that is said under a field, undefined when the page has to say it. */
    refuse: (body: unknown): null | undefined => {
      const found = refusedAs(body);
      if (found === undefined) {
        return undefined;
      }
      setRefused({ draft, problems: found });
      checked.send();
      return null;
    },
  };
}
