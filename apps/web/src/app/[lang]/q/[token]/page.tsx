import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OutsideApp } from "#src/components/public/OutsideApp.tsx";
import { isCodeShape } from "#src/lib/code-shape.ts";
import { isLanguage } from "#src/lib/language.ts";
import { closedPage } from "#src/lib/page-metadata.ts";

type Props = Readonly<{ params: Promise<{ lang: string; token: string }> }>;

/**
 * Its URL holds a quest's code, which completes that quest for whoever has it: never indexed, never sent on as a
 * referrer.
 */
export const generateMetadata = async ({ params }: Props): Promise<Metadata> =>
  closedPage((await params).lang, "scan.title");

/**
 * What a phone camera opens when it scans a quest's QR outside the app (T-104). Its title already says what to do: scan
 * the code inside the Questify app, where the server checks it (T-105).
 */
export default async function ScanPage({ params }: Props) {
  const { lang, token } = await params;
  if (!isLanguage(lang) || !isCodeShape(token)) {
    notFound();
  }
  return <OutsideApp language={lang} path={`/q/${token}`} art="quest-scan" title="scan.title" />;
}
