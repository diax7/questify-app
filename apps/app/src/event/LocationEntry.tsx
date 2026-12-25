import type { Theme } from "@questify/shared";
import { useEffect, useRef, useState } from "react";
import { Linking, Modal, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Alarm, Button } from "#src/components/Controls.tsx";
import { modalAnimation } from "#src/components/motion-choice.ts";
import { sheetOpened } from "#src/components/sheet-count.ts";
import type { EntryProps } from "#src/event/entry.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import {
  checkInRead,
  nativeReader,
  type LocationReader,
  type Position,
} from "#src/event/location.ts";
import { completeQuest } from "#src/event/quests-api.ts";
import { SendButton } from "#src/event/SendButton.tsx";
import { useSending } from "#src/event/sending.ts";
import { useRefusal } from "#src/event/use-refusal.ts";
import { openProof } from "#src/event/Verification.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { useReduceMotion } from "#src/motion/settings.ts";
import { platform } from "#src/platform/current.ts";
import { useThemedStyles } from "#src/theme/theme.tsx";

let shared: Promise<LocationReader | null> | undefined;

/** The phone's location module, loaded once on first use; null in a build without it. */
export function useLocationReader(): LocationReader | null | undefined {
  const [reader, setReader] = useState<LocationReader | null | undefined>(undefined);
  useEffect(() => {
    let current = true;
    shared ??= nativeReader();
    void shared.then((loaded) => {
      if (current) {
        setReader(loaded);
      }
    });
    return () => {
      current = false;
    };
  }, []);
  return reader;
}

/**
 * Why Questify reads location, with one button, "Continue", that always opens the system prompt (ADR-208; Apple 5.1.1
 * (iv): no "Not now" and no close on this message).
 */
export function LocationExplanation({ onContinue }: Readonly<{ onContinue: () => void }>) {
  const { t } = useI18n();
  return (
    <>
      <AppText variant="label" accessibilityRole="header">
        {t("location.explainTitle")}
      </AppText>
      <AppText>{t("location.explainBody")}</AppText>
      <Button label={t("location.continue")} onPress={onContinue} />
    </>
  );
}

/** The explanation on its own, shown once after joining an in-person event with a venue pin. */
export function LocationPrompt({
  visible,
  onContinue,
}: Readonly<{ visible: boolean; onContinue: () => void }>) {
  const styles = useThemedStyles(makeStyles);
  const reduce = useReduceMotion();
  // A sheet of its own: the live poll card waits while it is open (T-306).
  useEffect(() => (visible ? sheetOpened() : undefined), [visible]);
  return (
    <Modal
      visible={visible}
      transparent
      animationType={modalAnimation(reduce)}
      onRequestClose={onContinue}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <LocationExplanation onContinue={onContinue} />
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (theme: Theme) => ({
  backdrop: { flex: 1, justifyContent: "flex-end" as const },
  sheet: {
    gap: theme.spacing.md,
    padding: theme.spacing.xl,
    borderTopLeftRadius: theme.radius.lg,
    borderTopRightRadius: theme.radius.lg,
    backgroundColor: theme.colors.background,
  },
});

/** Why no position could be read, and what else gets the player on. */
const UNREAD = {
  denied: "location.denied",
  timeout: "location.timeout",
  unavailable: "location.unavailable",
} as const;

type Step = "ready" | "reading" | "ask" | keyof typeof UNREAD;

/** Reads a fresh position, asking for it only after the explanation, and gives null when the page now says why not. */
function usePosition(reader: LocationReader | null | undefined) {
  const [step, setStep] = useState<Step>("ready");
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  const read = async (): Promise<Position | null> => {
    setStep("reading");
    const answer = await checkInRead(reader ?? null, Date.now);
    // The page was left while the phone was still looking for itself.
    if (!here.current) return null;
    setStep(answer.kind === "position" ? "ready" : answer.kind);
    return answer.kind === "position" ? answer.position : null;
  };
  const ask = async (): Promise<Position | null> => {
    if ((await reader?.ask()) === "granted") return read();
    setStep("denied");
    return null;
  };
  return { step, read, ask };
}

/** Why the phone does not know where it is, with the way to its settings when they say no. */
function Unread({ why }: Readonly<{ why: keyof typeof UNREAD }>) {
  const { t } = useI18n();
  return (
    <>
      <Alarm text={t(UNREAD[why])} />
      {why === "denied" && platform !== "web" ? (
        <Button
          kind="quiet"
          label={t("location.openSettings")}
          onPress={() => void Linking.openSettings().catch(() => undefined)}
        />
      ) : null}
    </>
  );
}

/** "Check in here" with a fresh position (FR-215). */
function CheckIn({
  quest,
  onPaid,
  onRefused,
  reader,
}: EntryProps & Readonly<{ reader: LocationReader | undefined }>) {
  const { t } = useI18n();
  const { busy, send } = useSending();
  const { step, read, ask } = usePosition(reader);
  const { refuse, ...refusal } = useRefusal();
  // Where the player stood when nobody could say whether it counted: the same goes out again, so it is one check-in.
  const lost = useRef<Position | null>(null);
  const checkIn = async (find: () => Promise<Position | null>) => {
    refuse(null);
    const position = lost.current ?? (await find());
    if (position === null) return;
    const answer = await send(JSON.stringify(position), (key) =>
      completeQuest(api.session, quest.id, { type: "location", position }, key),
    );
    if (answer === null) return;
    lost.current = answer.kind === "network" || answer.kind === "failed" ? position : null;
    if (answer.kind === "completed") {
      onPaid(answer);
      return;
    }
    refuse(answer);
    onRefused(answer);
  };
  if (step === "ask") return <LocationExplanation onContinue={() => void checkIn(ask)} />;
  const reading = step === "reading";
  const words = reading ? "location.checking" : busy ? "journal.check" : "location.checkIn";
  return (
    <>
      {step === "ready" || step === "reading" ? null : <Unread why={step} />}
      <SendButton
        refusal={refusal}
        label={t(words)}
        busy={reading || busy}
        disabled={reader === undefined}
        onPress={() => void checkIn(read)}
      />
    </>
  );
}

/**
 * A quest at a place (FR-215, FR-216): a check-in with the phone's position, and always the code at the spot beside it.
 * While the platform's switch is off, or in a build without the location module, the code is the only way.
 */
export function LocationEntry(entry: EntryProps) {
  const { t } = useI18n();
  const { eventId, locationOn } = useEvent();
  const reader = useLocationReader();
  const { quest } = entry;
  if (quest.state !== "open") return null;
  const onlyCode = !locationOn || reader === null;
  return (
    <>
      {onlyCode ? null : <CheckIn {...entry} reader={reader} />}
      <Button
        kind={onlyCode ? "primary" : "quiet"}
        label={t("questsTab.scan")}
        onPress={() => openProof("scan", eventId, quest.id)}
      />
    </>
  );
}
