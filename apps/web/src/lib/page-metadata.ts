import { EXPEDITION, type Language, type MessageKey } from "@questify/shared";
import type { Metadata } from "next";
import { webConfig } from "#src/lib/config.ts";
import { isLanguage, otherLanguage, translatorFor } from "#src/lib/language.ts";
import { SHARED_SITE } from "#src/lib/site-pictures.ts";

/** One page's address in both languages. `path` is what follows the language: "/help", "" for the first page. */
export const addressesOf = (origin: string, path: string): Readonly<Record<Language, string>> => ({
  ar: `${origin}/ar${path}`,
  en: `${origin}/en${path}`,
});

const LOCALES = { ar: "ar_SA", en: "en_US" } as const;

/** A page's name for the tab. The layout adds "· Questify" to every page but the first one, which stands beside it. */
const titleOf = (path: string, name: string) =>
  path === "" ? { absolute: `${name} · ${EXPEDITION.name}` } : name;

/**
 * What a page anyone may find says to a search engine and in a shared link: its name, one line about it, its address in
 * both languages and Questify's picture.
 */
export function openPage(
  lang: string,
  {
    path,
    title,
    says = "visit.meta.site",
  }: Readonly<{
    path: string;
    /** The page's own heading; left out for a signed-in person's home, which names itself. */
    title?: MessageKey;
    says?: MessageKey;
  }>,
): Metadata {
  if (!isLanguage(lang)) {
    return {};
  }
  const t = translatorFor(lang);
  const { webOrigin } = webConfig();
  const languages = addressesOf(webOrigin, path);
  const description = t(says);
  return {
    ...(title === undefined ? {} : { title: titleOf(path, t(title)) }),
    description,
    alternates: { canonical: languages[lang], languages },
    openGraph: {
      title: title === undefined ? EXPEDITION.name : t(title),
      description,
      url: languages[lang],
      siteName: EXPEDITION.name,
      locale: LOCALES[lang],
      alternateLocale: LOCALES[otherLanguage(lang)],
      type: "website",
      images: [
        {
          url: `${webOrigin}${SHARED_SITE[lang]}`,
          width: 1200,
          height: 630,
          type: "image/jpeg",
          alt: t("visit.headline"),
        },
      ],
    },
    twitter: { card: "summary_large_image" },
  };
}

/**
 * A page that belongs to the person who was sent its link: it has a name for the browser's tab, no search engine lists
 * it, and no other site is told its address.
 */
export const closedPage = (lang: string, title: MessageKey): Metadata => ({
  ...(isLanguage(lang) ? { title: translatorFor(lang)(title) } : {}),
  robots: { index: false, follow: false },
  referrer: "no-referrer",
});
