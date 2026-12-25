import { MESSAGES, REPORT_NOTE_MAX, REPORT_REASONS, type ReportReason } from "@questify/shared";
import { useState } from "react";
import { View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { Button, Field, Problem } from "#src/components/Controls.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Reasons } from "#src/operator/Reasons.tsx";
import { sendReport, type ReportOutcome, type ReportSubject } from "#src/questify/report-api.ts";

/** A report while it is written (FR-1411): why, a note from whoever likes to add one, and what came of sending it. */
export function useReport(subject: ReportSubject) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<ReportOutcome | null>(null);
  const send = async () => {
    if (reason === null || busy) return;
    setBusy(true);
    setOutcome(null);
    setOutcome(await sendReport(api.session, subject, reason, note));
    setBusy(false);
  };
  const clear = () => {
    setReason(null);
    setNote("");
    setOutcome(null);
  };
  return { reason, setReason, note, setNote, busy, outcome, send, clear };
}

type Writing = Readonly<{ report: ReturnType<typeof useReport> }>;

const REFUSED = {
  limit: MESSAGES["contentReport.limit"],
  failed: MESSAGES["contentReport.failed"],
} as const;

/** Why, and a note; once it is sent, only the thanks (no outcome is ever told in v1). */
export function ReportForm({ report, onDone }: Writing & Readonly<{ onDone: () => void }>) {
  const { t } = useI18n();
  const { reason, note, outcome } = report;
  if (outcome === "sent")
    return (
      <StateView
        icon="checkmark-circle-outline"
        title={t("contentReport.thanks")}
        action={{ label: t("common.close"), onPress: onDone }}
        size="section"
      />
    );
  return (
    <View style={{ gap: 14 }}>
      <Reasons
        label={t("contentReport.title")}
        choices={REPORT_REASONS.map((id) => ({ id, label: t(`reports.reason.${id}`) }))}
        chosen={reason}
        onChoose={(id) => report.setReason(REPORT_REASONS.find((one) => one === id) ?? null)}
      />
      <Field
        label={t("contentReport.details")}
        value={note}
        maxLength={REPORT_NOTE_MAX}
        multiline
        onChangeText={report.setNote}
      />
      <Problem problem={outcome === null ? null : REFUSED[outcome]} />
    </View>
  );
}

function SendReport({ report }: Writing) {
  const { t } = useI18n();
  return (
    <Button
      label={t("contentReport.send")}
      disabled={report.reason === null}
      busy={report.busy}
      onPress={() => void report.send()}
    />
  );
}

/** The foot of the sheet that holds the form: Send, for as long as there is something to send. */
export const reportFoot = (report: Writing["report"]) =>
  report.outcome === "sent" ? undefined : <SendReport report={report} />;

/** The report as a sheet of its own. */
export function ReportSheet({
  subject,
  visible,
  onClose,
}: Readonly<{ subject: ReportSubject; visible: boolean; onClose: () => void }>) {
  const { t } = useI18n();
  const report = useReport(subject);
  const close = () => {
    onClose();
    report.clear();
  };
  return (
    <Sheet
      visible={visible}
      title={t("contentReport.title")}
      onClose={close}
      busy={report.busy}
      footer={reportFoot(report)}
    >
      <ReportForm report={report} onDone={close} />
    </Sheet>
  );
}
