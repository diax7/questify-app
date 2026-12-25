"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useState } from "react";
import { Finder } from "#src/components/console/Finder.tsx";
import { GrowingRows } from "#src/components/console/GrowingRows.tsx";
import styles from "#src/components/console/console.module.css";
import { NothingFound } from "#src/components/console/Parts.tsx";
import {
  organizersPath,
  readOrganizerPage,
  type OrganizerRow,
} from "#src/lib/console-organizers.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useConsolePages, type RowsPage } from "#src/lib/use-console-pages.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import { ListRow } from "#src/ui/ListRow.tsx";
import { ListToolbar, useListFilter } from "#src/ui/ListToolbar.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { infoTip } from "#src/ui/info.tsx";

const STATUSES = ["active", "paused"] as const;

function readPage(body: unknown): RowsPage<OrganizerRow, string> | undefined {
  const page = readOrganizerPage(body);
  return page === undefined ? undefined : { rows: page.organizers, next: page.nextCursor };
}

/** One organizer: whether it is suspended, how many events it has that matter now, and who owns it. */
function OrganizerLine({ language, row }: Readonly<{ language: Language; row: OrganizerRow }>) {
  const t = translatorFor(language);
  const { live, scheduled, draft } = row.events;
  const many = (count: number) => ({ count: formatNumber(count, language) });
  return (
    <ListRow
      language={language}
      title={row.name}
      href={`/${language}/console/organizers/${row.id}`}
      state={
        <>
          {row.status === "paused" ? (
            <Badge tone="danger">{t("console.organizers.status.paused")}</Badge>
          ) : null}
          {live === 0 ? null : <Badge tone="success">{t("hq.organizers.live", many(live))}</Badge>}
          {scheduled === 0 ? null : (
            <Badge tone="info">{t("hq.organizers.scheduled", many(scheduled))}</Badge>
          )}
          {draft === 0 ? null : <Badge>{t("hq.organizers.drafts", many(draft))}</Badge>}
        </>
      }
      facts={[
        row.ownerEmail === null ? null : (
          <bdi key="owner" dir="ltr">
            {row.ownerEmail}
          </bdi>
        ),
      ]}
    />
  );
}

/**
 * The console's organizers (T-701): one search by name, slug or the owner's full email, and a filter by status. The API
 * writes down every list it gives, so it is asked when somebody presses Search or a filter, never while they type. An
 * owner's email stays out of the address.
 */
export function ConsoleOrganizers({ language }: Readonly<{ language: Language }>) {
  const t = translatorFor(language);
  const filter = useListFilter({ personal: true });
  const [asked, setAsked] = useState("");
  const status = STATUSES.find((one) => one === filter.show) ?? "";
  const list = useConsolePages<OrganizerRow, string>(
    (cursor) => organizersPath({ q: asked, status, cursor }),
    readPage,
  );
  const clear = () => {
    setAsked("");
    filter.clear();
  };
  const narrowed = asked !== "" || status !== "";
  return (
    <Stack>
      <PageHeader
        title={t("console.organizers.title")}
        info={infoTip(t, "console.organizers.intro")}
      />
      <div className={styles.tools}>
        <Finder
          language={language}
          label={t("hq.organizers.search")}
          asked={asked}
          list={list}
          find={setAsked}
        />
        <ListToolbar
          language={language}
          list={{ ...filter, show: status === "" ? "all" : status }}
          total={0}
          filters={[
            { key: "all", label: t("console.organizers.status.all") },
            ...STATUSES.map((key) => ({ key, label: t(`console.organizers.status.${key}`) })),
          ]}
        />
      </div>
      <GrowingRows
        language={language}
        label={t("console.organizers.title")}
        list={list}
        empty={
          narrowed ? (
            <NothingFound language={language} searched={asked !== ""} clear={clear} />
          ) : (
            <StateView art="guide-sleep" title={t("console.usage.empty")} />
          )
        }
        row={(row) => <OrganizerLine key={row.id} language={language} row={row} />}
      />
    </Stack>
  );
}
