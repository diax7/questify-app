import type { Metadata } from "next";
import localFont from "next/font/local";
import { notFound } from "next/navigation";
import type { CSSProperties, ReactNode } from "react";
import { PublicTexts } from "#src/components/PublicTexts.tsx";
import { directionOf, isLanguage, translatorFor } from "#src/lib/language.ts";
import { DEFAULT_THEME, EXPEDITION } from "@questify/shared";
import { PUBLIC_TEXTS } from "#src/lib/public-texts.ts";
import { SITE_ICONS } from "#src/lib/site-icons.ts";
import { themeVariables } from "#src/lib/theme.ts";
// oxlint-disable-next-line import/no-unassigned-import -- Next loads global CSS only through a side-effect import.
import "#src/app/globals.css";
// oxlint-disable-next-line import/no-unassigned-import -- the dashboard's design tokens (ADR-364), global like the above.
import "#src/ui/tokens.css";

// Local variable fonts from the approved artwork. Keep Latin before Arabic to preserve Western digits.
// Each face handles a different script, so a synthesized fallback in front of the next one would mask it.
// The two Latin faces say which letters are theirs, so Arabic words do not wait for a file that has none of them.
const display = localFont({
  src: "../../fonts/fraunces.woff2",
  weight: "500 800",
  variable: "--fraunces",
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0-5FF, U+1E00-2BFF" }],
});
const body = localFont({
  src: "../../fonts/dm.woff2",
  weight: "400 850",
  variable: "--dm",
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0-5FF, U+1E00-2BFF" }],
});
const naskh = localFont({
  src: "../../fonts/nk.woff2",
  weight: "400 700",
  variable: "--naskh",
  adjustFontFallback: false,
  preload: false,
});
const arabic = localFont({
  src: "../../fonts/ns.woff2",
  weight: "400 800",
  variable: "--arabic",
  adjustFontFallback: false,
  preload: false,
});

type Props = Readonly<{ children: ReactNode; params: Promise<{ lang: string }> }>;

const ICONS: Metadata["icons"] = {
  icon: [
    { url: SITE_ICONS.tab, sizes: "48x48" },
    { url: SITE_ICONS.bookmark, type: "image/png", sizes: "192x192" },
  ],
  apple: SITE_ICONS.homeScreen,
};

/** A page's title is its own name in front of "Questify", from the server and from `ui/page-heading.ts` alike (CP8). */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  return {
    title: { default: EXPEDITION.name, template: `%s · ${EXPEDITION.name}` },
    ...(isLanguage(lang) ? { description: translatorFor(lang)("visit.meta.site") } : {}),
    icons: ICONS,
  };
}

/** The root of every page: the language and its direction are on `<html>` from the first byte (FR-1506). */
export default async function LanguageLayout({ children, params }: Props) {
  const { lang } = await params;
  if (!isLanguage(lang)) {
    notFound();
  }
  return (
    <html
      lang={lang}
      dir={directionOf(lang)}
      className={`${display.variable} ${body.variable} ${naskh.variable} ${arabic.variable}`}
      style={
        {
          ...themeVariables(DEFAULT_THEME),
          "--pine": EXPEDITION.pine,
          "--night": EXPEDITION.night,
          "--brass": EXPEDITION.gold,
          "--brass-ink": EXPEDITION.brassInk,
          "--gleam": EXPEDITION.gleam,
          "--action-shadow": EXPEDITION.actionShadow,
          "--error": EXPEDITION.error,
          "--paper": EXPEDITION.paper,
          "--cream": EXPEDITION.cream,
          "--ink": EXPEDITION.ink,
        } as CSSProperties
      }
    >
      <body>
        <PublicTexts language={lang} texts={PUBLIC_TEXTS[lang]}>
          {children}
        </PublicTexts>
      </body>
    </html>
  );
}
