"use client";

import {
  formatLocalMonth,
  formatNumber,
  type Language,
  type QuestifySeason,
} from "@questify/shared";
import { useId, useState } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import shared from "#src/components/console/console.module.css";
import styles from "#src/components/console/seasons.module.css";
import {
  SEASONS_API,
  openingMonth,
  readSeason,
  readSeasons,
  seasonPath,
  type SeasonListing,
} from "#src/lib/console-seasons.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { Avatar } from "#src/ui/Avatar.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";

type Speaks = Readonly<{ language: Language }>;

/** So many of a month's ranking the server keeps. */
const KEPT = 10;

function TopTen({ language, season }: Speaks & Readonly<{ season: QuestifySeason }>) {
  const t = translatorFor(language);
  const month = formatLocalMonth(season.month, language);
  if (season.rows.length === 0) {
    return <StateView art="guide-sleep" title={t("console.seasons.empty", { month })} />;
  }
  return (
    <List flat long ordered label={t("console.seasons.top", { month })}>
      {season.rows.map(({ rank, username, avatar, equipment, xp, level }) => (
        <ListRow
          key={rank}
          language={language}
          picture={
            <span className={styles.place}>
              <span className={styles.rank}>{formatNumber(rank, language)}</span>
              <Avatar
                name={equipment.character?.visualKey ?? avatar}
                frame={equipment.frame?.visualKey}
                username={username}
                size={40}
              />
            </span>
          }
          title={`@${username}`}
          facts={[t("console.seasons.level", { level: formatNumber(level, language) })]}
          figure={t("explore.xp", { xp: formatNumber(xp, language) })}
        />
      ))}
    </List>
  );
}

/** A season's top ten, read when its row is opened. */
function Top({ language, month }: Speaks & Readonly<{ month: string }>) {
  const read = useConsoleRead(seasonPath(month), readSeason);
  return (
    <Answer language={language} read={read}>
      {(season) => <TopTen language={language} season={season} />}
    </Answer>
  );
}

/** One month and how many were ranked in it. It opens to its top ten, when anybody was, and says so when more were. */
function Season({
  language,
  season: { month, current, players },
  opened,
  toggle,
}: Speaks & Readonly<{ season: SeasonListing; opened: boolean; toggle: () => void }>) {
  const t = translatorFor(language);
  const id = useId();
  const played = players > 0;
  const count = formatNumber(players, language);
  return (
    <>
      <ListRow
        language={language}
        title={formatLocalMonth(month, language)}
        opens={played ? { id, opened, toggle } : undefined}
        state={current ? <Badge tone="success">{t("console.seasons.current")}</Badge> : undefined}
        facts={[
          opened && players > KEPT
            ? t("hq.seasons.first", { shown: formatNumber(KEPT, language), count })
            : t("console.seasons.players", { count }),
        ]}
      />
      {played && opened ? (
        <li id={id} className={`${shared.opened} ${styles.top}`}>
          <Top language={language} month={month} />
        </li>
      ) : null}
    </>
  );
}

function Seasons({ language, seasons }: Speaks & Readonly<{ seasons: readonly SeasonListing[] }>) {
  const [open, setOpen] = useState(() => openingMonth(seasons));
  if (seasons.length === 0) {
    return <StateView art="guide-sleep" title={translatorFor(language)("hq.seasons.none")} />;
  }
  return (
    <List label={translatorFor(language)("console.seasons.title")}>
      {seasons.map((season) => (
        <Season
          key={season.month}
          language={language}
          season={season}
          opened={open === season.month}
          toggle={() => setOpen(open === season.month ? null : season.month)}
        />
      ))}
    </List>
  );
}

/**
 * The seasons of Questify's ranking (T-408c, FR-1786, ADR-323): every month, the newest first, with how many were ranked
 * and its top ten. It opens on the current one. Read only: a season ends by itself, so nothing here starts one again.
 */
export function SeasonsPage({ language }: Speaks) {
  const t = translatorFor(language);
  const read = useConsoleRead(SEASONS_API, readSeasons);
  return (
    <Stack>
      <PageHeader title={t("console.seasons.title")} info={infoTip(t, "console.seasons.intro")} />
      <Answer language={language} read={read}>
        {(seasons) => <Seasons language={language} seasons={seasons} />}
      </Answer>
    </Stack>
  );
}
