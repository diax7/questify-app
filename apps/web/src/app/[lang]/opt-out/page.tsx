import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OptOutForm } from "#src/components/OptOutForm.tsx";
import { isLanguage } from "#src/lib/language.ts";
import { channelOfToken } from "#src/lib/opt-out.ts";
import { closedPage } from "#src/lib/page-metadata.ts";
import { AppShell } from "#src/ui/Shell.tsx";

type Props = Readonly<{
  params: Promise<{ lang: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}>;

export const generateMetadata = async ({ params }: Props): Promise<Metadata> =>
  closedPage((await params).lang, "optOut.title");

/**
 * Where the opt-out link in a promotional message lands (T-407, FR-1114): open to anyone, no app and no sign-in. The
 * link's token is the proof; the page never shows who it belongs to.
 */
export default async function OptOutPage({ params, searchParams }: Props) {
  const { lang } = await params;
  if (!isLanguage(lang)) {
    notFound();
  }
  const { t: raw } = await searchParams;
  const token = typeof raw === "string" ? raw : null;
  return (
    <AppShell
      area="public"
      language={lang}
      path={token === null ? "/opt-out" : `/opt-out?t=${encodeURIComponent(token)}`}
      narrow
    >
      <OptOutForm language={lang} token={token} channel={channelOfToken(token ?? undefined)} />
    </AppShell>
  );
}
