"use client";

import type { Language } from "@questify/shared";
import { useParams, useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition, type FormEvent } from "react";
import styles from "#src/components/public/code-form.module.css";
import { decodedPath } from "#src/lib/decoded-path.ts";
import { eventPathOf } from "#src/lib/event-code.ts";
import { translatorFor } from "#src/lib/language.ts";
import { Button } from "#src/ui/Button.tsx";
import { IconButton } from "#src/ui/IconControl.tsx";

/** The field with its two buttons. `failed` is the code that led to the open page, or empty. */
function CodeField({
  language,
  failed,
  busy,
}: Readonly<{ language: Language; failed: string; busy: boolean }>) {
  const t = translatorFor(language);
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const fresh = useRef(true);
  // The same code would only lead here again: Join waits until it is another one.
  const [same, setSame] = useState(failed !== "");
  const pathOf = (typed: string) => eventPathOf(typed, language);
  const typed = () =>
    setSame(failed !== "" && pathOf(field.current?.value ?? "") === pathOf(failed));
  return (
    <>
      <label className={styles.label} htmlFor={id}>
        {t("eventPage.code")}
      </label>
      <input
        ref={field}
        id={id}
        className={styles.code}
        name="code"
        defaultValue={failed}
        // Only to know that nothing stands in it (`:placeholder-shown`).
        placeholder=" "
        dir="ltr"
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        onInput={typed}
        onFocus={() => {
          // The first touch selects the wrong code as a whole, so the right one takes its place.
          if (fresh.current) requestAnimationFrame(() => field.current?.select());
          fresh.current = false;
        }}
      />
      <IconButton
        icon="close"
        label={t("visit.clear")}
        className={styles.clear}
        onClick={() => {
          if (field.current === null) return;
          field.current.value = "";
          // Nothing is left to select: a selection a moment later would take the first letters typed after this.
          fresh.current = false;
          field.current.focus();
          typed();
        }}
      />
      <Button
        type="submit"
        variant="primary"
        className={styles.go}
        aria-disabled={same || busy}
        aria-busy={busy}
      >
        {t("visit.join")}
      </Button>
    </>
  );
}

/**
 * The one thing a guest types: the code of their event. It takes the code or the event's whole link. On the page of a
 * code that led nowhere, that code stands in the field, to be corrected. Without scripts the form asks the server for
 * the same page (`app/[lang]/e/route.ts`).
 */
export function JoinCodeForm({ language }: Readonly<{ language: Language }>) {
  const router = useRouter();
  const { code = "" } = useParams<{ code?: string }>();
  const failed = decodedPath(code) ?? "";
  const [busy, open] = useTransition();
  const join = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const field = event.currentTarget.elements.namedItem("code") as HTMLInputElement;
    const path = eventPathOf(field.value, language);
    if (path === null || path === eventPathOf(failed, language)) field.focus();
    else if (!busy) open(() => router.push(path));
  };
  return (
    <form className={styles.form} action={`/${language}/e`} method="get" onSubmit={join}>
      <CodeField key={failed} language={language} failed={failed} busy={busy} />
    </form>
  );
}
