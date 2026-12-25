import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OutsideApp } from "#src/components/public/OutsideApp.tsx";
import { isCodeShape } from "#src/lib/code-shape.ts";
import { isLanguage } from "#src/lib/language.ts";
import { closedPage } from "#src/lib/page-metadata.ts";

type Props = Readonly<{ params: Promise<{ lang: string; token: string }> }>;

/**
 * Its URL holds a station's rotating code (T-309), which completes a quest when scanned in the app: never indexed.
 */
export const generateMetadata = async ({ params }: Props): Promise<Metadata> =>
  closedPage((await params).lang, "screen.landing.title");

/**
 * What a phone camera opens when it scans a station's code outside the app (T-309, FR-314): the app's own scanner reads
 * it, where the server checks it.
 */
export default async function ScreenCodePage({ params }: Props) {
  const { lang, token } = await params;
  if (!isLanguage(lang) || !isCodeShape(token)) {
    notFound();
  }
  return (
    <OutsideApp
      language={lang}
      path={`/s/${token}`}
      art="quest-scan"
      title="screen.landing.title"
      fact="screen.landing"
    />
  );
}
