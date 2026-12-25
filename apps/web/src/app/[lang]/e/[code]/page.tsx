import {
  EXPEDITION,
  formatEventTime,
  joinLink,
  type Language,
  type MessageKey,
} from "@questify/shared";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { EventUnread, TooManyCodes } from "#src/components/public/EventStates.tsx";
import { EventPageBody } from "#src/components/public/Invitation.tsx";
import type { CardEvent, CardResult } from "#src/lib/event-card.ts";
import { cardFor } from "#src/lib/event-lookup.ts";
import { textIn } from "#src/lib/invitation-landing.ts";
import { isLanguage } from "#src/lib/language.ts";
import { closedPage } from "#src/lib/page-metadata.ts";
import { sharePictureOf } from "#src/lib/share-picture.ts";
import { AppShell } from "#src/ui/Shell.tsx";

type Props = Readonly<{ params: Promise<{ lang: string; code: string }> }>;

const saysWhereAndWhen = (event: CardEvent, language: Language): string =>
  [
    textIn(event.venue, language),
    formatEventTime(new Date(event.startsAt), event.timezone, language),
  ]
    .filter((part) => part !== "")
    .join(" · ");

/** What the browser's tab says while there is no event to name. */
const WITHOUT_EVENT = {
  not_found: "visit.noEvent",
  throttled: "visit.wait",
  unavailable: "state.failed",
} as const satisfies Record<Exclude<CardResult["kind"], "found">, MessageKey>;

/** The link preview (FR-116): the event's name, where and when, and its own picture. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, code } = await params;
  if (!isLanguage(lang)) {
    return {};
  }
  const result = await cardFor(code);
  if (result.kind !== "found") {
    return closedPage(lang, WITHOUT_EVENT[result.kind]);
  }
  const { event } = result;
  const title = textIn(event.name, lang);
  const description = saysWhereAndWhen(event, lang);
  const languages = { ar: joinLink(event.joinCode, "ar"), en: joinLink(event.joinCode, "en") };
  return {
    // The share picture's absolute URL: crawlers ignore relative ones.
    metadataBase: new URL(new URL(languages[lang]).origin),
    title,
    description,
    alternates: { canonical: languages[lang], languages },
    openGraph: {
      title,
      description,
      images: [{ url: sharePictureOf(result), alt: title }],
      url: languages[lang],
      siteName: EXPEDITION.name,
      locale: lang === "ar" ? "ar_SA" : "en_US",
      type: "website",
    },
    twitter: { card: "summary_large_image", title, description },
    // The code is the secret of an unlisted or private event (FR-105): never indexed.
    robots:
      event.access === "public" ? { index: true, follow: true } : { index: false, follow: false },
  };
}

type Shown = Exclude<CardResult, { kind: "not_found" }>;

function bodyOf(result: Shown, code: string, language: Language): ReactNode {
  if (result.kind === "found") {
    return <EventPageBody found={result} now={new Date()} language={language} />;
  }
  return result.kind === "throttled" ? (
    <TooManyCodes language={language} code={code} wait={result.wait} />
  ) : (
    <EventUnread language={language} code={code} />
  );
}

/**
 * The event's web page (T-112; FR-113 to FR-116, FR-1741): what the join QR and the invite link open on a phone without
 * the app. It is the event's invitation. Any access type opens by its code (FR-105); an unknown one is not found. When
 * the API cannot answer, the app is still the way in.
 */
export default async function EventPage({ params }: Props) {
  const { lang, code } = await params;
  if (!isLanguage(lang)) {
    notFound();
  }
  const result = await cardFor(code);
  if (result.kind === "not_found") {
    notFound();
  }
  const upper = code.toUpperCase();
  return (
    <AppShell area="public" language={lang} path={`/e/${upper}`}>
      {bodyOf(result, upper, lang)}
    </AppShell>
  );
}
