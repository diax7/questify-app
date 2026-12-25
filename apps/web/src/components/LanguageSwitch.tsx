"use client";

import type { Language } from "@questify/shared";
import { usePathname, useRouter } from "next/navigation";
import {
  LANGUAGE_NAMES,
  otherLanguage,
  pathAfterLanguage,
  translatorFor,
} from "#src/lib/language.ts";
import { IconLink } from "#src/ui/IconControl.tsx";

/**
 * The top bar's language switch: a globe icon whose name and tooltip say which language it switches to. Without a
 * `path` it opens the same page in the other language, read from the open address, so it stays right while the pages
 * beside a persistent shell change. What stands behind the # of the address goes with it: the token of a link somebody
 * was sent, or the part of a long page. A token that its page has taken out already is found again in its memory.
 */
export function LanguageSwitch({
  language,
  path,
}: Readonly<{ language: Language; path: string | undefined }>) {
  const router = useRouter();
  const open = pathAfterLanguage(usePathname());
  const other = otherLanguage(language);
  const href = `/${other}${path ?? open}`;
  return (
    <IconLink
      icon="globe"
      label={translatorFor(language)("shell.switchLanguage", { language: LANGUAGE_NAMES[other] })}
      href={href}
      hrefLang={other}
      onNavigate={(event) => {
        if (window.location.hash === "") return;
        event.preventDefault();
        router.push(`${href}${window.location.hash}`);
      }}
    />
  );
}
