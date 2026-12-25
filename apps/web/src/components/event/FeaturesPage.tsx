"use client";

import type { EventLayers, Language } from "@questify/shared";
import { Children, useId, type ReactNode } from "react";
import { AddOnRow } from "#src/components/event/AddOnRow.tsx";
import { SwitchBoard, featureRows } from "#src/components/event/FeatureRows.tsx";
import { Halves } from "#src/components/event/Halves.tsx";
import { StreakDrawer } from "#src/components/event/StreakDrawer.tsx";
import { StreakRow, useStreak } from "#src/components/event/StreakRow.tsx";
import { eventApi, useEventInfo, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { FEATURE_GROUPS } from "#src/lib/event-features.ts";
import { addOnRows, readEventLayers } from "#src/lib/event-layers.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { List } from "#src/ui/ListRow.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack, SubHeading } from "#src/ui/Section.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";

/** A list of features under its name; nothing when the organizer has none of them. */
function Group({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  const id = useId();
  return Children.toArray(children).length === 0 ? null : (
    <Stack as="section" aria-labelledby={id}>
      <SubHeading as="h2" id={id}>
        {title}
      </SubHeading>
      <List>{children}</List>
    </Stack>
  );
}

/** The features Questify has for this event, in lists of their kind, and the add-ons it opens per event. */
function Features({
  info,
  layers,
  streak,
}: Readonly<{ info: EventInfo; layers: EventLayers; streak: ReturnType<typeof useStreak> }>) {
  const { language } = info;
  const t = useTranslator(language);
  const drawer = useDrawerAddress();
  const { quests, contest, pages } = FEATURE_GROUPS;
  return (
    <SwitchBoard language={language}>
      <Halves
        first={
          <>
            <Group title={t(quests.title)}>{featureRows(info, layers, quests.names)}</Group>
            <Group title={t(contest.title)}>
              {featureRows(info, layers, contest.names)}
              <StreakRow info={info} {...streak} href={drawer.editHref("streak")} />
            </Group>
          </>
        }
        second={
          <>
            <Group title={t(pages.title)}>{featureRows(info, layers, pages.names)}</Group>
            <Group title={t("wizard.addons.list")}>
              {addOnRows(layers).map((row) => (
                <AddOnRow key={row.key} info={info} row={row} />
              ))}
            </Group>
          </>
        }
      />
      {drawer.editing === "streak" &&
      streak.state.kind === "ready" &&
      streak.state.value.multiDay ? (
        <StreakDrawer
          info={info}
          settings={streak.state.value}
          again={streak.refresh}
          close={drawer.close}
        />
      ) : null}
    </SwitchBoard>
  );
}

function Loaded({ info }: Readonly<{ info: EventInfo }>) {
  const t = useTranslator(info.language);
  const api = eventApi(info);
  const { state, reload } = useEventRead(`${api}/features`, readEventLayers, api);
  const streak = useStreak(info);
  if (state.kind === "failed") {
    return <Failed language={info.language} retry={() => void reload()} />;
  }
  return state.kind === "loading" || streak.state.kind === "loading" ? (
    <Skeleton label={t("common.loading")} shape="list" />
  ) : (
    <Features info={info} layers={state.value} streak={streak} />
  );
}

/** The event's features, each on or off (FR-1009), its day streak and its add-ons. Only the owner changes them. */
export function FeaturesPage({ language }: Readonly<{ language: Language }>) {
  const t = useTranslator(language);
  const info = useEventInfo();
  return (
    <Stack>
      <PageHeader
        title={t("studio.menu.features")}
        meta={info?.owner === false ? <Badge>{t("studio.state.ownerOnly")}</Badge> : undefined}
      />
      {info === null ? null : <Loaded key={info.eventId} info={info} />}
    </Stack>
  );
}
