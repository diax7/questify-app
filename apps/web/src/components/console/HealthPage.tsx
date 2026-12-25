"use client";

import type { HealthFact, HealthTile, HealthView, Language } from "@questify/shared";
import { Fragment, useId, useState } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import { LIVE_NOW } from "#src/components/console/ConsoleTodayParts.tsx";
import styles from "#src/components/console/console.module.css";
import { Part } from "#src/components/console/Parts.tsx";
import { nameIn, pageWay, underLine } from "#src/lib/console.ts";
import {
  HEALTH_API,
  cappedCount,
  factValue,
  readHealthView,
  saidOf,
  worstFirst,
} from "#src/lib/console-platform.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import { InfoTip } from "#src/ui/InfoTip.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { FactList, Stack } from "#src/ui/Section.tsx";

type Speaks = Readonly<{ language: Language }>;

const STATE_TONE = { ok: "success", warning: "warning", down: "danger" } as const;

/** The page reads the health again every half minute while it is looked at; the API allows 60 reads a minute. */
const EVERY_MS = 30_000;
/** The point entries of one event are counted up to this many, so a busy event reads "100,000+". */
const ENTRIES_CAP = 100_001;

function Facts({
  language,
  label,
  facts,
}: Speaks & Readonly<{ label: string; facts: readonly HealthFact[] }>) {
  const t = translatorFor(language);
  return (
    <FactList label={label}>
      {facts.map((fact) => (
        <Fragment key={fact.key}>
          <dt>{t(`console.health.fact.${fact.key}`)}</dt>
          <dd>{factValue(t, fact, language)}</dd>
        </Fragment>
      ))}
    </FactList>
  );
}

/** The live events with the most points given in the last hour, each the way to its page. */
function Busiest({ language, busiest }: Speaks & Readonly<{ busiest: HealthView["busiest"] }>) {
  const t = translatorFor(language);
  const title = t("console.health.busiest");
  return busiest.length === 0 ? null : (
    <Part title={title}>
      <List label={title}>
        {busiest.map((event) => (
          <ListRow
            key={event.id}
            language={language}
            title={nameIn(event.name, language)}
            href={`/${language}/console/events/${event.id}`}
            quote={underLine(language, [event.organizer])}
            facts={[
              t("console.health.busiestEntries", {
                count: cappedCount(event.entries, language, ENTRIES_CAP),
              }),
            ]}
          />
        ))}
      </List>
    </Part>
  );
}

type Unfold = Readonly<{ id: string; opened: boolean; toggle: () => void }>;

/** Where a part of the system leads or what it unfolds: which events are live, and late, stands on Today. */
function wayOf(key: HealthTile["key"], language: Language, unfold: Unfold | undefined) {
  if (key === "events") {
    return { href: `/${language}/console#${LIVE_NOW}` };
  }
  return unfold === undefined ? {} : { opens: unfold };
}

/** One part of the system: how it is, and in one line what is wrong with it and by how much. It opens to the rest. */
function PartRow({ language, part }: Speaks & Readonly<{ part: HealthTile }>) {
  const { key, state, reasons, facts } = part;
  const t = translatorFor(language);
  const id = useId();
  const [opened, setOpened] = useState(false);
  const name = t(`console.health.tile.${key}`);
  const unfolds = key !== "events" && facts.length > 0;
  const unfold = unfolds ? { id, opened, toggle: () => setOpened(!opened) } : undefined;
  return (
    <>
      <ListRow
        language={language}
        title={name}
        {...wayOf(key, language, unfold)}
        state={
          reasons.length === 0 ? undefined : (
            <span className={styles.above}>
              <InfoTip label={t("common.info")} subject={name}>
                {reasons.map((reason) => t(`console.health.reason.${reason}`)).join(" ")}
              </InfoTip>
            </span>
          )
        }
        figure={<Badge tone={STATE_TONE[state]}>{t(`hq.state.${state}`)}</Badge>}
        quote={underLine(
          language,
          saidOf(part).map((fact) =>
            pageWay(
              language,
              t("hq.fact", {
                name: t(`console.health.fact.${fact.key}`),
                value: factValue(t, fact, language),
              }),
            ),
          ),
        )}
      />
      {unfolds && opened ? (
        <li id={id} className={styles.opened}>
          <Facts language={language} label={name} facts={facts} />
        </li>
      ) : null}
    </>
  );
}

/**
 * How the system is (T-709, FR-1783): its six parts, the worst first, each with a state in a word. Counts and flags only.
 * It reads again by itself every half minute while it is looked at.
 */
export function HealthPage({ language }: Speaks) {
  const t = translatorFor(language);
  const read = useConsoleRead(HEALTH_API, readHealthView, EVERY_MS);
  const title = t("console.health.title");
  return (
    <Stack>
      <PageHeader title={title} />
      <Answer language={language} read={read}>
        {({ tiles, busiest }) => (
          <>
            <List label={title}>
              {worstFirst(tiles).map((part) => (
                <PartRow key={part.key} language={language} part={part} />
              ))}
            </List>
            <Busiest language={language} busiest={busiest} />
          </>
        )}
      </Answer>
    </Stack>
  );
}
