"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { eventApi } from "#src/components/organizer/EventScope.tsx";
import { LanguageKeys } from "#src/components/phone/LanguageKeys.tsx";
import { FirstSheet } from "#src/components/report/FirstSheet.tsx";
import styles from "#src/components/report/report.module.css";
import { TablesSheet } from "#src/components/report/TablesSheet.tsx";
import { usePrint, useSources } from "#src/components/report/use-paper.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { paperOf, type Sources } from "#src/lib/report-sheet.ts";
import { Button } from "#src/ui/Button.tsx";
import { Checkbox } from "#src/ui/Field.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/** How it is printed: in the paper's own language, and with or without the tables behind it. */
function Options({
  language,
  spoken,
  speak,
  withTables,
  add,
}: Readonly<{
  language: Language;
  spoken: Language;
  speak: (language: Language) => void;
  withTables: boolean;
  add: (withTables: boolean) => void;
}>) {
  const t = useTranslator(language);
  return (
    <>
      <LanguageKeys label={t("office.paperLanguage")} value={spoken} choose={speak} />
      <Checkbox
        label={t("office.withTables")}
        checked={withTables}
        onChange={({ target }) => add(target.checked)}
      />
    </>
  );
}

/** The paper itself: the sheet that stands on its own, and the tables when they were asked for. */
function Desk({
  spoken,
  sources,
  organizer,
  withTables,
}: Readonly<{ spoken: Language; sources: Sources; organizer: string; withTables: boolean }>) {
  const paper = paperOf(sources);
  return (
    <div className={styles.desk}>
      <FirstSheet language={spoken} report={sources.report} paper={paper} organizer={organizer} />
      {withTables ? <TablesSheet language={spoken} sources={sources} paper={paper} /> : null}
    </div>
  );
}

/**
 * The event's report as it will lie on paper (T-608, FR-1208, ADR-393): one sheet of A4 for a sponsor or a client, in
 * either language, and with one tick the tables behind it. The browser's own print dialog also saves it as a PDF.
 */
export function ReportPage({
  language,
  organizerId,
  eventId,
  organizer,
}: Readonly<{ language: Language; organizerId: string; eventId: string; organizer: string }>) {
  const t = useTranslator(language);
  const api = eventApi({ organizerId, eventId });
  const { read, values } = useSources(api);
  const [spoken, speak] = useState(language);
  const [withTables, setWithTables] = useState(false);
  const { busy, print } = usePrint(language, api);
  // Before anybody has joined there is nothing to put on paper.
  const empty = values?.report.headline.joined === 0;
  const sources = empty ? null : values;
  return (
    <Stack>
      <PageHeader
        title={t("report.title")}
        actions={
          sources === null ? undefined : (
            <Options
              language={language}
              spoken={spoken}
              speak={speak}
              withTables={withTables}
              add={setWithTables}
            />
          )
        }
        primary={
          empty ? undefined : (
            <Button
              variant="primary"
              disabled={sources === null || busy}
              onClick={() => void print()}
            >
              <Icon name="file" />
              {t("report.print")}
            </Button>
          )
        }
      />
      <Awaited language={language} read={read} shape="figures">
        {empty ? <StateView art="guide-wait" title={t("studio.empty.analytics")} /> : null}
        {sources === null ? null : (
          <Desk spoken={spoken} sources={sources} organizer={organizer} withTables={withTables} />
        )}
      </Awaited>
    </Stack>
  );
}
