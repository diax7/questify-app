"use client";

import type { ChangeSetSummary, Language } from "@questify/shared";
import { HistoryList } from "#src/components/history/HistoryList.tsx";
import { PreparedChanges } from "#src/components/history/PreparedChanges.tsx";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { eventApi } from "#src/components/organizer/EventScope.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { readChangeSets } from "#src/lib/change-sets.ts";
import { useAddress } from "#src/ui/address.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Waiting } from "#src/ui/PageTabs.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { Tabs } from "#src/ui/Tabs.tsx";

type Place = Readonly<{ language: Language; organizerId: string; eventId: string }>;

/** The value of `view` in the address that shows the prepared changes instead of the history. */
const PREPARED = "prepared";

/** The two views of the page, with how many sets still wait beside the second one's name. */
function Views({
  language,
  sets,
  prepared,
  turn,
}: Readonly<{
  language: Language;
  sets: readonly ChangeSetSummary[];
  prepared: boolean;
  turn: (prepared: boolean) => void;
}>) {
  const t = useTranslator(language);
  const count = sets.filter(({ status }) => status === "open").length;
  return (
    <Tabs
      label={t("studio.menu.history")}
      items={[
        {
          key: "history",
          label: t("studio.menu.history"),
          current: !prepared,
          select: () => turn(false),
        },
        {
          key: PREPARED,
          label: (
            <>
              {t("office.prepared")}
              <Waiting count={count} says={t("studio.menu.waiting", { count })} />
            </>
          ),
          current: prepared,
          select: () => turn(true),
        },
      ]}
    />
  );
}

/**
 * Who changed what in the event, and when (FR-1029). Changes that were prepared for review have a view of their own
 * (T-604b, FR-1034, FR-1035), which is there only when an event has some.
 */
export function HistoryPage(place: Place) {
  const { language } = place;
  const t = useTranslator(language);
  const api = eventApi(place);
  const changes = useEventRead(`${api}/change-sets`, readChangeSets, api);
  const { state } = changes;
  const { read, turn } = useAddress(["view"]);
  const asked = read("view") === PREPARED;
  const sets = state.kind === "ready" ? state.value : [];
  // Until it is known whether there are any, the view that was asked for stays; a failed read says so there.
  const views = sets.length > 0 || state.kind === "failed" || (asked && state.kind === "loading");
  const prepared = asked && views;
  return (
    <Stack>
      <PageHeader title={t("studio.menu.history")} />
      {views ? (
        <Views
          language={language}
          sets={sets}
          prepared={prepared}
          turn={(there) => turn(there ? { view: PREPARED } : {})}
        />
      ) : null}
      {prepared ? (
        <Awaited language={language} read={changes}>
          <PreparedChanges language={language} api={api} sets={sets} />
        </Awaited>
      ) : (
        <HistoryList language={language} api={api} />
      )}
    </Stack>
  );
}
