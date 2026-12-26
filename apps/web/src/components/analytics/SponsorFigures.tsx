"use client";

import {
  sponsorTotalsSchema,
  type GroupPart,
  type Language,
  type SponsorTotals,
  type TeamSponsor,
} from "@questify/shared";
import styles from "#src/components/analytics/analytics.module.css";
import { useCountText } from "#src/components/analytics/use-count-words.ts";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { eventPages, useEventInfo } from "#src/components/organizer/EventScope.tsx";
import { PagePart } from "#src/components/organizer/PagePart.tsx";
import { useTold } from "#src/components/report/use-told.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { FIGURES_EVERY_MS } from "#src/lib/analytics-reads.ts";
import { textFor, type Bilingual } from "#src/lib/quests.ts";
import { sponsorName } from "#src/lib/sponsors.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { BarRows, Figure, PanelGrid, Tile } from "#src/ui/Charts.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { Section } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";

const readTotals = (body: unknown) => sponsorTotalsSchema.safeParse(body).data;

type Row = Readonly<{ id: string; name: Bilingual; count: GroupPart }>;

/** Only a number that is said has a bar: beside "Fewer than 5" or "5+" it would say it again. */
const barOf = (count: GroupPart): number => (typeof count === "number" ? count : 0);

/** The three totals over the lists: who came to the sponsor, what they did and what they took. */
function Totals({
  language,
  totals: { visits, completions, redemptions },
}: Readonly<{ language: Language; totals: SponsorTotals }>) {
  const t = useTranslator(language);
  const count = useCountText(language);
  return (
    <div className={styles.tiles}>
      <Tile title={t("analytics.sponsor.visits")} info={infoTip(t, "analytics.sponsor.visitsHint")}>
        <Figure>{count(visits)}</Figure>
      </Tile>
      <Tile title={t("analytics.sponsor.completions")}>
        <Figure>{count(completions)}</Figure>
      </Tile>
      <Tile title={t("analytics.sponsor.redemptions")}>
        <Figure>{count(redemptions)}</Figure>
      </Tile>
    </div>
  );
}

/** One kind of the sponsor's items, each with how many people it reached; no card for a kind the sponsor has none of. */
function Items({
  language,
  title,
  rows,
  say,
}: Readonly<{
  language: Language;
  title: string;
  rows: readonly Row[];
  /** What a number is of: players, or rewards redeemed. */
  say: "analytics.sponsor.players" | "analytics.rewards.redeemed";
}>) {
  const t = useTranslator(language);
  const told = useTold(language);
  const most = Math.max(1, ...rows.map(({ count }) => barOf(count)));
  return rows.length === 0 ? null : (
    <Section level={3} title={title}>
      <BarRows
        rows={rows.map(({ id, name, count }) => ({
          key: id,
          label: <bdi>{textFor(name, language)}</bdi>,
          value: typeof count === "number" ? t(say, { count: told(count) }) : told(count),
          share: barOf(count) / most,
        }))}
      />
    </Section>
  );
}

/** What the sponsor's items brought, or, when nothing carries its name yet, the way to where a quest gets a sponsor. */
function Reached({
  language,
  totals: { quests, categories, rewards, souvenirs },
}: Readonly<{ language: Language; totals: SponsorTotals }>) {
  const t = useTranslator(language);
  const info = useEventInfo();
  if (quests.length + categories.length + rewards.length + souvenirs.length === 0) {
    return (
      <StateView
        art="guide-wait"
        title={t("analytics.sponsor.empty")}
        action={
          info === null ? undefined : (
            <ButtonLink href={`${eventPages(info)}/quests`}>{t("quests.title")}</ButtonLink>
          )
        }
      />
    );
  }
  return (
    <PanelGrid>
      <Items
        language={language}
        title={t("analytics.group.quests")}
        rows={[
          ...quests.map(({ id, title, players }) => ({ id, name: title, count: players })),
          ...categories.map(({ id, name, players }) => ({ id, name, count: players })),
        ]}
        say="analytics.sponsor.players"
      />
      <Items
        language={language}
        title={t("analytics.group.rewards")}
        rows={rewards.map(({ id, name, redeemed }) => ({ id, name, count: redeemed }))}
        say="analytics.rewards.redeemed"
      />
      <Items
        language={language}
        title={t("analytics.group.souvenirs")}
        rows={souvenirs.map(({ id, name, earned }) => ({ id, name, count: earned }))}
        say="analytics.sponsor.players"
      />
    </PanelGrid>
  );
}

/** One sponsor's totals (FR-1306, FR-1626): visits, completions and redemptions, never a player. */
export function SponsorFigures({
  language,
  api,
  sponsor,
}: Readonly<{ language: Language; api: string; sponsor: TeamSponsor }>) {
  const t = useTranslator(language);
  const path = `${api}/analytics/sponsors/${sponsor.id}`;
  const read = useConsoleRead(path, readTotals, FIGURES_EVERY_MS);
  return (
    <PagePart title={t("analytics.sponsor.title", { name: sponsorName(sponsor, language) })}>
      <Awaited language={language} read={read} shape="figures">
        {read.state.kind === "ready" ? (
          <>
            <Totals language={language} totals={read.state.value} />
            <Reached language={language} totals={read.state.value} />
          </>
        ) : null}
      </Awaited>
    </PagePart>
  );
}
