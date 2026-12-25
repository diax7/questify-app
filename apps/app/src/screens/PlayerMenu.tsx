import { useState } from "react";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import { SpinningCoin } from "#src/components/motion.tsx";
import { RoundButton } from "#src/components/RoundButton.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { ReportForm, reportFoot, useReport } from "#src/questify/ReportSheet.tsx";
import { useBlock } from "#src/questify/use-block.ts";

/**
 * What a player can do about another one (FR-1411, FR-1415), behind one button at the end of the header: report them, or
 * block them. The report takes the place of the two rows, so there is only ever one sheet.
 */
export function PlayerMenu({
  username,
  eventId,
  onBlock,
}: Readonly<{
  username: string;
  /** Where their name was seen, so that event's team hears of a report too. */
  eventId: string | undefined;
  onBlock: () => void;
}>) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const report = useReport({ kind: "username", username, eventId });
  const close = () => {
    setOpen(false);
    setReporting(false);
    report.clear();
  };
  const block = useBlock(username, () => {
    close();
    onBlock();
  });
  return (
    <>
      <RoundButton
        icon="ellipsis-horizontal"
        label={`${t("contentReport.action")}, ${t("block.action")}`}
        onPress={() => setOpen(true)}
      />
      <Sheet
        visible={open}
        title={reporting ? t("contentReport.title") : isolatedLtr(`@${username}`)}
        onClose={close}
        busy={block.busy || report.busy}
        footer={reporting ? reportFoot(report) : undefined}
      >
        {reporting ? (
          <ReportForm report={report} onDone={close} />
        ) : (
          <Rows>
            <Row
              icon="flag-outline"
              title={t("contentReport.action")}
              onPress={() => setReporting(true)}
            />
            <Row
              icon="ban-outline"
              danger
              title={t("block.action")}
              end={block.busy ? <SpinningCoin size={22} /> : undefined}
              onPress={block.busy ? undefined : block.ask}
            />
          </Rows>
        )}
      </Sheet>
    </>
  );
}
