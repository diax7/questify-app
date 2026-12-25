"use client";

import { formatNumber, type Language } from "@questify/shared";
import { DatedMoment } from "#src/components/inbox/Ago.tsx";
import { EventList } from "#src/components/organizer/EventList.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { historyLines, readHistory, type HistoryLine } from "#src/lib/event-history.ts";
import { directionOf } from "#src/lib/language.ts";
import { usePages } from "#src/lib/use-pages.ts";
import { useNarrow } from "#src/lib/use-wide.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/**
 * What happened, to what, with what it was before, by whom and when. On a phone the thing it was about comes right under
 * the title, and the person and the time after it stay together.
 */
function Line({ language, line }: Readonly<{ language: Language; line: HistoryLine }>) {
  const t = useTranslator(language);
  const narrow = useNarrow();
  const { icon, title, detail, who, times } = line;
  const at = <DatedMoment iso={line.at} language={language} />;
  const signed = (
    <span key="signed" dir={directionOf(language)}>
      <bdi>{who}</bdi> · {at}
    </span>
  );
  return (
    <ListRow
      language={language}
      icon={icon}
      title={title}
      state={
        times === 1 ? undefined : (
          <Badge>{t("office.times", { count: formatNumber(times, language) })}</Badge>
        )
      }
      quote={narrow ? undefined : detail}
      facts={narrow ? [detail, signed] : [who]}
      figure={narrow ? undefined : at}
    />
  );
}

/** Everything the team has changed about the event, the newest first (FR-1029). */
export function HistoryList({ language, api }: Readonly<{ language: Language; api: string }>) {
  const t = useTranslator(language);
  const list = usePages({ path: `${api}/history`, read: readHistory, under: api, sized: false });
  const entries = list.pages.kind === "ready" ? list.pages.rows : [];
  return (
    <EventList
      language={language}
      list={list}
      empty={<StateView art="guide-read" title={t("studio.empty.history")} />}
    >
      <List label={t("studio.menu.history")}>
        {historyLines(entries, language, t).map((line) => (
          <Line key={line.id} language={language} line={line} />
        ))}
      </List>
    </EventList>
  );
}
