import { router, useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import { CameraPage } from "#src/components/CameraPage.tsx";
import { DayBar } from "#src/components/NightBar.tsx";
import { RehearsalStrip } from "#src/components/RehearsalStrip.tsx";
import { RoundButton } from "#src/components/RoundButton.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import { isRehearsalStatus } from "#src/event/rehearsal.ts";
import { useReviewDemo } from "#src/event/review-demo-flag.ts";
import { ReviewCodePicker } from "#src/event/ReviewCodePicker.tsx";
import { ScanResult } from "#src/event/ScanResult.tsx";
import { useScanner, type Scanner } from "#src/event/use-scanner.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { NfcTap, useNfcSupported } from "#src/nfc/NfcTap.tsx";
import { useWaysToTrail } from "#src/seal/use-ways-to-trail.ts";

/** Under the thumb: the tag beside the code, where the event has tags; and the codes the stores' reviewers pick from. */
function useOtherWays(scanner: Scanner, eventId: string, aiming: boolean, autoStart: boolean) {
  const { nfcOn } = useEvent();
  const nfc = useNfcSupported() === true && nfcOn;
  const review = useReviewDemo(eventId);
  if (!nfc && !review) return undefined;
  return (
    <>
      {nfc ? <NfcTap active={aiming} autoStart={autoStart} onRead={scanner.tap} /> : null}
      {review ? <ReviewCodePicker eventId={eventId} onScan={scanner.read} /> : null}
    </>
  );
}

/**
 * The scanner (FR-201, FR-303, FR-406, FR-621): the live camera only, never an image from the gallery. A read shows
 * "Scanned! Checking…" at once, then the server's answer: its seal, or the reason in clear words.
 */
export default function ScanQuestScreen() {
  const { t } = useI18n();
  const { eventId, events } = useEvent();
  const { nfc, quest } = useLocalSearchParams<{ nfc?: string; quest?: string }>();
  const scanner = useScanner(eventId, quest);
  const aiming = scanner.step.kind === "aiming";
  const out = useWaysToTrail(eventId, scanner.step.kind === "won");
  const event = events?.find(({ id }) => id === eventId);
  const others = useOtherWays(scanner, eventId, aiming, nfc === "1");
  return (
    <View style={s.page}>
      {/* It rests out of sight under what came of a code, so "Scan another" has it back at once. */}
      <View style={aiming ? s.page : s.resting}>
        <CameraPage
          title={t("scanner.title")}
          back={`/event/${eventId}/quests`}
          action={
            <RoundButton
              large
              icon="qr-code-outline"
              label={t("myQr.title")}
              onPress={() => router.push("/my-qr")}
            />
          }
          strip={<RehearsalStrip shown={isRehearsalStatus(event?.statusNow)} />}
          on={aiming}
          onRead={scanner.read}
          read={!aiming}
          notice={scanner.notice}
        >
          {others}
        </CameraPage>
      </View>
      {aiming ? null : (
        <View style={s.page}>
          <DayBar />
          <ScanResult scanner={scanner} eventId={eventId} out={out} />
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({ page: { flex: 1 }, resting: { display: "none" } });
