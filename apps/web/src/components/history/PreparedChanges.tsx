"use client";

import { formatNumber, type ChangeSetSummary, type Language } from "@questify/shared";
import { ReviewDrawer } from "#src/components/history/ReviewDrawer.tsx";
import { SetState } from "#src/components/history/SetState.tsx";
import { ShortMoment } from "#src/components/inbox/Ago.tsx";
import { useAnswered } from "#src/components/inbox/use-answered.ts";
import { useDropDeadLink, useOpened } from "#src/components/inbox/use-opened.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";

/**
 * The sets of changes that were prepared for the event, the newest first, and the one that is open for review. They are
 * made through the API; here they are read, applied and closed.
 */
export function PreparedChanges({
  language,
  api,
  sets,
}: Readonly<{ language: Language; api: string; sets: readonly ChangeSetSummary[] }>) {
  const t = useTranslator(language);
  const { editing, editHref, close } = useDrawerAddress();
  const opened = useOpened(sets, editing);
  const answered = useAnswered(opened !== null, close);
  useDropDeadLink(editing !== null && opened === null, close);
  const number = (count: number) => formatNumber(count, language);
  return (
    <>
      <List label={t("office.prepared")}>
        {sets.map((set) => (
          <ListRow
            key={set.id}
            language={language}
            icon="list"
            title={t("changeSets.items", { count: number(set.items) })}
            href={editHref(set.id)}
            state={<SetState language={language} status={set.status} />}
            facts={[
              set.status === "open" &&
                set.pending < set.items &&
                t("changeSets.waiting", { count: number(set.pending) }),
            ]}
            figure={<ShortMoment iso={set.createdAt} language={language} />}
          />
        ))}
      </List>
      {opened === null ? null : (
        <ReviewDrawer
          key={opened.id}
          language={language}
          api={api}
          set={opened}
          close={close}
          done={(says) => answered({ says })}
        />
      )}
    </>
  );
}
