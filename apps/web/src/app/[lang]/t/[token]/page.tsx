import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OutsideApp } from "#src/components/public/OutsideApp.tsx";
import { isCodeShape } from "#src/lib/code-shape.ts";
import { isLanguage } from "#src/lib/language.ts";
import { closedPage } from "#src/lib/page-metadata.ts";

type Props = Readonly<{ params: Promise<{ lang: string; token: string }> }>;

/**
 * Its URL holds an NFC tag's code (T-308), which completes a quest when read in the app: never indexed or referred.
 */
export const generateMetadata = async ({ params }: Props): Promise<Metadata> =>
  closedPage((await params).lang, "tag.landing.title");

/**
 * What a phone opens when it touches a Questify NFC tag outside the app (T-308, ADR-234): the app's own scanner reads
 * it, where the server checks it.
 */
export default async function TagPage({ params }: Props) {
  const { lang, token } = await params;
  if (!isLanguage(lang) || !isCodeShape(token)) {
    notFound();
  }
  return (
    <OutsideApp
      language={lang}
      path={`/t/${token}`}
      art="phone"
      title="tag.landing.title"
      fact="tag.landing"
    />
  );
}
