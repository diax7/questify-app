"use client";

import {
  USAGE_EVENTS_CAP,
  formatNumber,
  type FeatureUsageOrganizer,
  type FeatureUsageRow,
  type Language,
  type UsageEvents,
  type UsageOrganizer,
} from "@questify/shared";
import { useState } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import { Finder } from "#src/components/console/Finder.tsx";
import { GrowingRows } from "#src/components/console/GrowingRows.tsx";
import { NothingFound } from "#src/components/console/Parts.tsx";
import { Amount, NoAmount, Sheet, SheetRow } from "#src/components/console/Sheet.tsx";
import { nameIn } from "#src/lib/console.ts";
import { featureUsagePath, readFeatureUsagePage } from "#src/lib/console-feature-usage.ts";
import { nameKeyOf } from "#src/lib/console-switches.ts";
import {
  USAGE_API,
  readUsageEvents,
  readUsageOrganizers,
  usageEventsPath,
} from "#src/lib/console-usage.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useConsolePages, type RowsPage } from "#src/lib/use-console-pages.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Drawer } from "#src/ui/Drawer.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { InfoTip } from "#src/ui/InfoTip.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";

type Speaks = Readonly<{ language: Language }>;

/** One organizer's events with their figures, read when its drawer opens. */
function OrganizerEvents({ language, organizerId }: Speaks & Readonly<{ organizerId: string }>) {
  const t = translatorFor(language);
  const read = useConsoleRead(usageEventsPath(organizerId), readUsageEvents);
  const line = ({ alertEmails, invitationsSent, players }: UsageEvents["events"][number]) =>
    t("console.usage.eventFigures", {
      players: formatNumber(players, language),
      invitations: formatNumber(invitationsSent, language),
      alerts: formatNumber(alertEmails, language),
    });
  return (
    <Answer language={language} read={read}>
      {({ events }) =>
        events.length === 0 ? (
          <StateView art="guide-sleep" title={t("console.usage.noEvents")} />
        ) : (
          <List label={t("console.usage.events")}>
            {events.map((event) => (
              <ListRow
                key={event.id}
                language={language}
                title={nameIn(event.name, language)}
                href={`/${language}/console/events/${event.id}`}
                state={<Badge>{t(`events.status.${event.status}`)}</Badge>}
                facts={[line(event)]}
              />
            ))}
          </List>
        )
      }
    </Answer>
  );
}

function Organizers({
  language,
  organizers,
}: Speaks & Readonly<{ organizers: readonly UsageOrganizer[] }>) {
  const t = translatorFor(language);
  const { editing, editHref, close } = useDrawerAddress();
  const open = organizers.find(({ id }) => id === editing);
  if (organizers.length === 0) {
    return <StateView art="guide-sleep" title={t("console.usage.empty")} />;
  }
  return (
    <>
      <Sheet
        label={t("console.usage.title")}
        first={t("hq.organizer")}
        columns={[
          t("console.usage.events"),
          t("console.usage.players"),
          t("console.usage.invitations"),
          t("console.usage.alerts"),
        ]}
      >
        {organizers.map((organizer) => (
          <SheetRow key={organizer.id} title={organizer.name} href={editHref(organizer.id)}>
            {[
              <Amount key="events" language={language} of={organizer.events} />,
              <Amount key="players" language={language} of={organizer.players} />,
              <Amount key="invitations" language={language} of={organizer.invitationsSent} />,
              <Amount key="alerts" language={language} of={organizer.alertEmails} />,
            ]}
          </SheetRow>
        ))}
      </Sheet>
      {open === undefined ? null : (
        <Drawer language={language} title={<bdi>{open.name}</bdi>} about={open.id} close={close}>
          <OrganizerEvents language={language} organizerId={open.id} />
        </Drawer>
      )}
    </>
  );
}

/** What each organizer uses, in numbers (T-609, FR-1730): counts only, its events behind its name. */
export function UsagePage({ language }: Speaks) {
  const t = translatorFor(language);
  const read = useConsoleRead(USAGE_API, readUsageOrganizers);
  return (
    <Stack>
      <PageHeader title={t("console.usage.title")} info={infoTip(t, "console.usage.intro")} />
      <Answer language={language} read={read}>
        {(organizers) => <Organizers language={language} organizers={organizers} />}
      </Answer>
    </Stack>
  );
}

/** In how many events a feature is used, or where it is only on when it has no content of its own to count. */
function Used({ language, row }: Speaks & Readonly<{ row: FeatureUsageRow | undefined }>) {
  if (row?.effective !== true) {
    return <NoAmount>{translatorFor(language)("console.featureUsage.off")}</NoAmount>;
  }
  return <Amount language={language} of={row.eventsUsing ?? row.eventsOn} />;
}

function readPage(body: unknown): RowsPage<FeatureUsageOrganizer, string> | undefined {
  const page = readFeatureUsagePage(body);
  return page === undefined ? undefined : { rows: page.organizers, next: page.nextCursor };
}

/**
 * Which features each organizer uses (T-714, FR-1839, ADR-550): in how many of its events, "Off" where Questify or the
 * platform switched the feature off for it. Its name leads to its own features, where that is changed.
 */
export function FeatureUsagePage({ language }: Speaks) {
  const t = translatorFor(language);
  const [asked, setAsked] = useState("");
  const list = useConsolePages<FeatureUsageOrganizer, string>(
    (cursor) => featureUsagePath({ q: asked, cursor }),
    readPage,
  );
  const features = (list.state.kind === "ready" ? list.state.value[0]?.features : undefined) ?? [];
  const nameOf = (key: string) => {
    const known = nameKeyOf("feature", key);
    return known === undefined ? key : t(known);
  };
  return (
    <Stack>
      <PageHeader
        title={t("console.featureUsage.title")}
        info={
          <InfoTip label={t("common.info")}>
            {t("console.featureUsage.intro", { count: USAGE_EVENTS_CAP })}
          </InfoTip>
        }
        meta={t("hq.usage.inEvents")}
      />
      <Finder
        language={language}
        label={t("hq.usage.search")}
        asked={asked}
        list={list}
        find={setAsked}
      />
      <GrowingRows
        language={language}
        list={list}
        empty={
          asked === "" ? (
            <StateView art="guide-sleep" title={t("console.usage.empty")} />
          ) : (
            <NothingFound language={language} clear={() => setAsked("")} />
          )
        }
        frame={(rows) => (
          <Sheet
            label={t("hq.usage.inEvents")}
            first={t("hq.organizer")}
            columns={[t("console.usage.events"), ...features.map(({ key }) => nameOf(key))]}
          >
            {rows}
          </Sheet>
        )}
        row={(organizer) => (
          <SheetRow
            key={organizer.id}
            title={organizer.name}
            href={`/${language}/console/organizers/${organizer.id}?tab=features`}
          >
            {[
              <Amount key="events" language={language} of={organizer.events} />,
              ...features.map(({ key }) => (
                <Used
                  key={key}
                  language={language}
                  row={organizer.features.find((row) => row.key === key)}
                />
              )),
            ]}
          </SheetRow>
        )}
      />
    </Stack>
  );
}
