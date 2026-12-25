import type { Language } from "@questify/shared";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { EventUnread, TooManyCodes } from "#src/components/public/EventStates.tsx";
import styles from "#src/components/public/legal.module.css";
import { webConfig } from "#src/lib/config.ts";
import type { CardEvent } from "#src/lib/event-card.ts";
import { cardFor } from "#src/lib/event-lookup.ts";
import {
  clausesOf,
  conditionsOf,
  fetchRules,
  organizerTextIn,
  rulesLinesOf,
  type Clause,
  type RulesResult,
} from "#src/lib/event-rules.ts";
import { textIn } from "#src/lib/invitation-landing.ts";
import { isLanguage, translatorFor } from "#src/lib/language.ts";
import { closedPage } from "#src/lib/page-metadata.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { AppShell } from "#src/ui/Shell.tsx";
import { Prose } from "#src/ui/Text.tsx";

type Props = Readonly<{ params: Promise<{ lang: string; code: string }> }>;

export const generateMetadata = async ({ params }: Props): Promise<Metadata> =>
  closedPage((await params).lang, "rules.title");

type Found = Extract<RulesResult, { kind: "found" }>;

/** The event these rules are for; null when it could not be read. */
async function eventOf(code: string): Promise<CardEvent | null> {
  const found = await cardFor(code);
  return found.kind === "found" ? found.event : null;
}

/** The way on: into the event, or to the ones that are open when it is over. */
function Onward({
  over,
  href,
  language,
}: Readonly<{ over: boolean; href: string; language: Language }>) {
  return (
    <div className={styles.onward} data-over={over}>
      <ButtonLink variant="primary" href={over ? `/${language}` : href}>
        {translatorFor(language)(over ? "visit.more" : "visit.joinEvent")}
      </ButtonLink>
    </div>
  );
}

/** One line of the block, word for word. A prize's ranks stand in a column of their own. */
const Line = ({ clause }: Readonly<{ clause: Clause }>) =>
  clause.kind === "place" ? (
    <li className={styles.place}>
      <span>
        <span>{clause.ranks}</span> <strong dir="auto">{clause.prize}</strong>
      </span>
    </li>
  ) : (
    <li className={clause.kind === "winners" ? styles.winners : undefined}>
      <span>{clause.line}</span>
    </li>
  );

/** The organizer's own text, a line for each condition. */
function Conditions({ text, language }: Readonly<{ text: string; language: Language }>) {
  const conditions = conditionsOf(text, language);
  return conditions.length === 1 ? (
    <Prose dir="auto">{text}</Prose>
  ) : (
    <ul dir="auto">
      {conditions.map((condition) => (
        <li key={condition}>{condition}</li>
      ))}
    </ul>
  );
}

/** The rules Questify writes from the event's data, then the organizer's own text, and the way on to the event. */
async function Rules({
  result,
  code,
  language,
}: Readonly<{ result: Found; code: string; language: Language }>) {
  const t = translatorFor(language);
  const own = organizerTextIn(result.rules, language);
  const lines = rulesLinesOf(result, language);
  const invitation = `/${language}/e/${code}`;
  const event = await eventOf(code);
  return (
    <>
      <PageHeader
        title={t("rules.title")}
        back={{ href: invitation, label: t("common.back") }}
        meta={event === null ? null : <bdi>{textIn(event.name, language)}</bdi>}
      />
      <div className={styles.text}>
        <article>
          {lines === null ? null : (
            <section>
              <ol className={styles.clauses}>
                {clausesOf(lines, language).map((clause) => (
                  <Line key={clause.line} clause={clause} />
                ))}
              </ol>
            </section>
          )}
          {own === null ? null : (
            <section>
              <h2>{t("rules.organizerText")}</h2>
              <Conditions text={own} language={language} />
            </section>
          )}
        </article>
      </div>
      <Onward over={event?.statusNow === "ended"} href={invitation} language={language} />
    </>
  );
}

function bodyOf(
  result: Exclude<RulesResult, { kind: "not_found" }>,
  code: string,
  language: Language,
): ReactNode {
  if (result.kind === "found") {
    return <Rules result={result} code={code} language={language} />;
  }
  return result.kind === "throttled" ? (
    <TooManyCodes language={language} code={code} wait={result.wait} />
  ) : (
    <EventUnread language={language} code={code} />
  );
}

/**
 * An event's official rules (FR-1707, ADR-165; STORE_COMPLIANCE §1.12). Opens without the app, with the join card's
 * visibility: a draft, an archived event or a wrong code has none, and leads to the page of its code.
 */
export default async function RulesPage({ params }: Props) {
  const { lang, code } = await params;
  if (!isLanguage(lang)) {
    notFound();
  }
  const upper = code.toUpperCase();
  const result = await fetchRules({
    apiOrigin: webConfig().apiOrigin,
    code: upper,
    forwardedFor: (await headers()).get("x-forwarded-for"),
  });
  // The event's own page has the rest to say: its invitation without rules, or that there is no such event.
  if (result.kind === "not_found") {
    redirect(`/${lang}/e/${upper}`);
  }
  return (
    <AppShell area="public" language={lang} path={`/e/${upper}/rules`} narrow>
      {bodyOf(result, upper, lang)}
    </AppShell>
  );
}
