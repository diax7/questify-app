"use client";

import { useParams } from "next/navigation";
import { isLanguage, translatorFor } from "#src/lib/language.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Failed } from "#src/ui/Failed.tsx";

/** What Next hands an `error.tsx`: `retry` reads and draws the page again. */
export type CrashProps = Readonly<{ error: unknown; retry: () => void }>;

/**
 * The `error.tsx` of a route group: stands in the place of a page that crashed, inside the group's shell, so the menu
 * stays. An error file is given no params, so the language comes from the address.
 */
export function CrashedPage({ retry }: CrashProps) {
  const { lang } = useParams<{ lang?: string }>();
  const language = isLanguage(lang) ? lang : "en";
  return (
    <Failed
      language={language}
      size="page"
      retry={retry}
      second={
        <ButtonLink href={`/${language}`}>{translatorFor(language)("visit.home")}</ButtonLink>
      }
    />
  );
}
