"use client";

import { formatNumber, termFor, type Language } from "@questify/shared";
import { useState } from "react";
import { PagePart } from "#src/components/organizer/PagePart.tsx";
import { Podium } from "#src/components/overview/Podium.tsx";
import { useEventTerms, useTranslator } from "#src/components/TermsScope.tsx";
import { handleOf } from "#src/lib/players.ts";
import { named, prizeStatusKey, type Place, type Results } from "#src/lib/prizes.ts";
import { ON_PODIUM, tiedAmong } from "#src/lib/result-steps.ts";
import { Avatar } from "#src/ui/Avatar.tsx";
import { Button, ButtonLink } from "#src/ui/Button.tsx";
import { Badge, Muted, ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/** So many places are shown before "View more". */
const FIRST = 10;

const STATUS_TONE: Readonly<Record<string, "success" | "warning" | "neutral">> = {
  handed_over: "success",
  reserved: "warning",
};

/** What is open about somebody while it can still change their place, then where their prize is. */
function Standing({
  language,
  place: { openFlags, prizeStatus },
  settled,
}: Readonly<{ language: Language; place: Place; settled: boolean }>) {
  const t = useTranslator(language);
  const where = prizeStatus === null ? null : prizeStatusKey(prizeStatus);
  return (
    <>
      {settled || openFlags === 0 ? null : (
        <Badge tone="danger">
          {t("results.flags", { count: formatNumber(openFlags, language) })}
        </Badge>
      )}
      {where === null || prizeStatus === null ? null : (
        <Badge tone={STATUS_TONE[prizeStatus] ?? "neutral"}>{t(where)}</Badge>
      )}
    </>
  );
}

type Row = Readonly<{
  language: Language;
  place: Place;
  /** As many points as somebody else, where that decides something. */
  tied: boolean;
  settled: boolean;
}>;

function PlaceRow({ language, place, tied, settled }: Row) {
  const t = useTranslator(language);
  const currency = termFor(useEventTerms().currency, language);
  const { rank, player, score, prize } = place;
  return (
    <ListRow
      language={language}
      picture={
        <Avatar
          name={player.avatar}
          frame={player.frame}
          username={player.username ?? ""}
          size={44}
        />
      }
      title={handleOf(player.username, language)}
      state={<Standing language={language} place={place} settled={settled} />}
      facts={[
        t("results.place", { rank: formatNumber(rank, language) }),
        prize === null ? null : named(prize.name, language),
        tied ? t("office.tie") : null,
      ]}
      figure={
        <>
          <ScreenReaderOnly>{t("players.points", { currency })}: </ScreenReaderOnly>
          <strong>{formatNumber(score, language)}</strong>
        </>
      }
    />
  );
}

/** Everybody after the podium: the first of them, the others on request. */
function Others({
  language,
  places,
  tied,
  settled,
}: Readonly<{
  language: Language;
  places: readonly Place[];
  tied: ReadonlySet<string>;
  settled: boolean;
}>) {
  const t = useTranslator(language);
  const [all, setAll] = useState(false);
  const rows = places.slice(ON_PODIUM, all ? undefined : FIRST);
  return (
    <>
      {rows.length === 0 ? null : (
        <List ordered label={t("results.title")}>
          {rows.map((place) => (
            <PlaceRow
              key={place.enrollmentId}
              language={language}
              place={place}
              tied={tied.has(place.enrollmentId)}
              settled={settled}
            />
          ))}
        </List>
      )}
      {all || places.length <= FIRST ? null : (
        <Button onClick={() => setAll(true)}>{t("analytics.viewMore")}</Button>
      )}
    </>
  );
}

/**
 * The places of the ranking with the prizes they win: as they are now while the event runs, frozen once they are
 * confirmed. The first three stand on the podium. `cases` is the page of the open cases about players.
 */
export function Places({
  language,
  results: { state, places },
  cases,
}: Readonly<{ language: Language; results: Results; cases: string }>) {
  const t = useTranslator(language);
  const settled = state === "confirmed" || state === "revealed";
  const flagged = !settled && places.some(({ openFlags }) => openFlags > 0);
  const tied = tiedAmong(places);
  return (
    <PagePart
      title={t(settled ? "results.title" : "office.placesNow")}
      aside={
        flagged ? (
          <ButtonLink size="sm" href={cases}>
            {t("results.reviewFlags")}
          </ButtonLink>
        ) : undefined
      }
    >
      {places.length === 0 ? (
        <StateView art="podium" title={t("results.empty")} />
      ) : (
        <Podium
          language={language}
          places={places.slice(0, ON_PODIUM)}
          note={(place) => (
            <>
              {tied.has(place.enrollmentId) ? <Muted as="span">{t("office.tie")}</Muted> : null}
              <Standing language={language} place={place} settled={settled} />
            </>
          )}
        />
      )}
      <Others language={language} places={places} tied={tied} settled={settled} />
    </PagePart>
  );
}
