import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLanguage, translatorFor } from "#src/lib/language.ts";
import { closedPage } from "#src/lib/page-metadata.ts";
import { AppShell } from "#src/ui/Shell.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import styles from "#src/components/device.module.css";

type Props = Readonly<{ params: Promise<{ lang: string }> }>;

/** The pairing code rides in the fragment of this page's address: never indexed, never a referrer. */
export const generateMetadata = async ({ params }: Props): Promise<Metadata> =>
  closedPage((await params).lang, "pair.landing.title");

/**
 * What a phone camera opens when it scans a pairing page's QR outside the app (T-309): it reads nothing and calls
 * nothing; it says to pair from staff mode, which reads the code from the same QR.
 */
export default async function PairPage({ params }: Props) {
  const { lang } = await params;
  if (!isLanguage(lang)) {
    notFound();
  }
  const t = translatorFor(lang);
  return (
    <AppShell area="public" language={lang} path="/pair" narrow>
      <StateView
        size="page"
        art="phone"
        title={t("pair.landing.title")}
        fact={<span className={styles.appPath}>{t("venue.pairApp")}</span>}
      />
    </AppShell>
  );
}
