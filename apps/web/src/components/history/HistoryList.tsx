"use client";

import type { EventHistoryEntry, Language } from "@questify/shared";
import { ShortMoment } from "#src/components/inbox/Ago.tsx";
import { EventList } from "#src/components/organizer/EventList.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  historyDetail,
  historyIcon,
  historyWho,
  historyWords,
  readHistory,
} from "#src/lib/event-history.ts";
import { usePages } from "#src/lib/use-pages.ts";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/** What happened, to what, with what it was before, by whom and when. */
function Entry({ language, entry }: Readonly<{ language: Language; entry: EventHistoryEntry }>) {
  const t = useTranslator(language);
  return (
    <ListRow
      language={language}
      icon={historyIcon(entry.action)}
      title={t(historyWords(entry.action))}
      quote={historyDetail(entry, language, t)}
      facts={[historyWho(entry, t)]}
      figure={<ShortMoment iso={entry.at} language={language} />}
    />
  );
}

/** Everything the team has changed about the event, the newest first (FR-1029). */
export function HistoryList({ language, api }: Readonly<{ language: Language; api: string }>) {
  const t = useTranslator(language);
  const list = usePages({ path: `${api}/history`, read: readHistory, under: api, sized: false });
  const rows = list.pages.kind === "ready" ? list.pages.rows : [];
  return (
    <EventList
      language={language}
      list={list}
      empty={<StateView art="guide-read" title={t("studio.empty.history")} />}
    >
      <List label={t("studio.menu.history")}>
        {rows.map((entry) => (
          <Entry key={entry.id} language={language} entry={entry} />
        ))}
      </List>
    </EventList>
  );
}
