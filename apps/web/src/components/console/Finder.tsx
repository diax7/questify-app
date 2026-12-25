"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import styles from "#src/components/console/console.module.css";
import { translatorFor } from "#src/lib/language.ts";
import type { GrowingList } from "#src/lib/use-console-pages.ts";
import { Button } from "#src/ui/Button.tsx";
import { Field, Input } from "#src/ui/Field.tsx";

/**
 * A search that the API answers. It asks when somebody presses Search or Enter, never while they type: the console's
 * reads are limited, and most of them are written down. What was asked last stands in it, also when the page changes it.
 * The same words pressed again read the list anew, and the button shows that an answer is on its way.
 */
export function Finder({
  language,
  label,
  asked,
  second = false,
  waits = false,
  list,
  find,
}: Readonly<{
  language: Language;
  label: string;
  /** What the list shows now. */
  asked: string;
  /** The page has a first button already: this one steps back. */
  second?: boolean;
  /** The page shows nothing before a search, so the cursor stands in it from the start. */
  waits?: boolean;
  /** The list it searches, where the page holds it; without one, `find` hears the same words again too. */
  list?: Pick<GrowingList<unknown, unknown>, "state" | "busy" | "growing" | "reload">;
  find: (text: string) => void;
}>) {
  const [typed, setTyped] = useState(asked);
  const [last, setLast] = useState(asked);
  if (last !== asked) {
    setLast(asked);
    setTyped(asked);
  }
  const ask = () => {
    const text = typed.trim();
    if (text === asked && list !== undefined) {
      void list.reload();
    } else {
      find(text);
    }
  };
  const busy = list?.state.kind === "ready" && list.busy && !list.growing;
  return (
    <search className={styles.finder}>
      <form
        className={styles.ask}
        onSubmit={(sent) => {
          sent.preventDefault();
          ask();
        }}
      >
        <Field label={label}>
          <Input
            type="search"
            dir="auto"
            maxLength={254}
            autoComplete="off"
            autoFocus={waits}
            value={typed}
            onChange={(changed) => setTyped(changed.target.value)}
          />
        </Field>
        <Button type="submit" variant={second ? undefined : "primary"} aria-busy={busy}>
          {translatorFor(language)("console.organizers.find")}
        </Button>
      </form>
    </search>
  );
}
