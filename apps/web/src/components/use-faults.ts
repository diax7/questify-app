"use client";

import { useState, type FormEvent } from "react";
import type { Faults } from "#src/lib/entrance-faults.ts";
import { focusFirst } from "#src/ui/focus-first.ts";

/** What the API found wrong with a field, and the text it found it in: it stands until that text changes. */
type Refused<Name> = Readonly<{ name: Name; of: string; text: string }>;

const valueIn = (form: HTMLFormElement, name: string): string =>
  String(new FormData(form).get(name) ?? "");

/**
 * What is wrong with a form that keeps what is typed to itself, such as one a password manager fills in (`noValidate`,
 * never the browser's own words): once it was sent, every field that is empty or wrong says so under itself in the page's
 * language, the first of them has the focus, and a line goes as soon as its field is in order.
 */
export function useFaults<Name extends string>(check: (form: HTMLFormElement) => Faults<Name>) {
  /** Null until the form was sent: before that nothing in it is called wrong. */
  const [found, setFound] = useState<Faults<Name> | null>(null);
  const [refused, setRefused] = useState<Refused<Name> | null>(null);
  const said = (refused === null ? {} : { [refused.name]: refused.text }) as Faults<Name>;
  return {
    faults: { ...said, ...found },
    /** Whether the form may go; if not, it says why. */
    passes: (form: HTMLFormElement): boolean => {
      const wrong = check(form);
      setRefused(null);
      setFound(wrong);
      const right = Object.keys(wrong).length === 0;
      if (!right) focusFirst(form);
      return right;
    },
    /** The API refused what stands in `name`. */
    refuse: (form: HTMLFormElement, name: Name, text: string): void => {
      setRefused({ name, of: valueIn(form, name), text });
      focusFirst(form);
    },
    /** For the form's `onInput`. */
    typed: ({ currentTarget: form }: FormEvent<HTMLFormElement>): void => {
      if (refused !== null && valueIn(form, refused.name) !== refused.of) setRefused(null);
      if (found !== null) setFound(check(form));
    },
  };
}
