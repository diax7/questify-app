import { useState } from "react";
import { Button } from "#src/components/Controls.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import type { ReportSubject } from "#src/questify/report-api.ts";
import { ReportSheet } from "#src/questify/ReportSheet.tsx";

/**
 * Report on any quest, reward, announcement, session, sponsor, event page, profile or ranking row (FR-1411,
 * STORE_COMPLIANCE 1.2, T-705b): a reason, an optional note, Send. The player is thanked and told nothing more (no
 * outcome notice in v1); the report goes to Questify's queue, and a username reported in an event to its team too.
 */
export function ReportButton({ subject }: Readonly<{ subject: ReportSubject }>) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        kind="text"
        label={t(subject.kind === "quest" ? "trail.report" : "contentReport.action")}
        onPress={() => setOpen(true)}
      />
      <ReportSheet subject={subject} visible={open} onClose={() => setOpen(false)} />
    </>
  );
}
