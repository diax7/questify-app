import { browser } from "#src/platform/browser.ts";
import { platform } from "#src/platform/current.ts";
import * as Haptics from "#src/platform/haptics.ts";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { CameraPage } from "#src/components/CameraPage.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import {
  OPEN_GATE,
  cameraOrigin,
  passes,
  questCodeOrigin,
  type ScanGate,
} from "#src/event/scan.ts";
import { CodeForm } from "#src/home/CodeForm.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { classifyJoinScan } from "#src/join/join-scan.ts";

/** The one extra web origin this build reads codes from (a staging demo, or development): as the event scanner. */
const EXTRA_ORIGIN = questCodeOrigin(process.env["EXPO_PUBLIC_QUEST_CODE_ORIGIN"], __DEV__);
const SCANNER_ORIGIN = cameraOrigin(
  EXTRA_ORIGIN,
  platform === "web" ? browser().location?.origin : undefined,
);

/** Haptics never block a scan: a phone without them simply stays still. */
const buzz = (run: () => Promise<void>) => void run().catch(() => undefined);

type ScanNotice = "joinScan.eventOnly" | "joinScan.notJoin";

/** What each read does: opens an invite or a join card, or sets the one notice for a code that cannot open here. */
function useJoinScanner() {
  const [notice, setNotice] = useState<ScanNotice | null>(null);
  const gate = useRef<ScanGate>(OPEN_GATE);
  const scanned = (data: string) => {
    if (!passes(gate.current, data)) {
      return;
    }
    const scan = classifyJoinScan(data, SCANNER_ORIGIN);
    if (scan.kind === "invite" || scan.kind === "join") {
      gate.current = { busy: true, ignored: null };
      router.replace(
        scan.kind === "invite"
          ? `/operator-invite/${scan.token}`
          : { pathname: "/join/[code]", params: { code: scan.code, via: "qr" } },
      );
      return;
    }
    gate.current = { busy: false, ignored: data };
    setNotice(scan.kind === "event_only" ? "joinScan.eventOnly" : "joinScan.notJoin");
    buzz(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning));
  };
  return { notice, scanned };
}

/**
 * The center button outside an event (FR-831, FR-1614, ADR-324): the live camera, reading event join codes and operator
 * invites. A code that belongs inside an event says to open the event first; the same unrecognised code is reported once.
 * A person whose camera cannot read it types the code (PG-31).
 */
export function JoinScanScreen() {
  const { t } = useI18n();
  const { notice, scanned } = useJoinScanner();
  const [typing, setTyping] = useState(false);
  return (
    <>
      <CameraPage
        back="/home"
        title={t("joinScan.title")}
        on={!typing}
        onRead={scanned}
        notice={notice === null ? null : t(notice)}
      >
        <Button kind="quiet" label={t("arrival.typeCode")} onPress={() => setTyping(true)} />
      </CameraPage>
      <Sheet visible={typing} title={t("arrival.typeCode")} onClose={() => setTyping(false)}>
        <CodeForm instead />
      </Sheet>
    </>
  );
}
