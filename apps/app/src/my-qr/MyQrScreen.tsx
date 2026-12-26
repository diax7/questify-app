import { useKeepAwake } from "expo-keep-awake";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { usePlayer } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { RoundButton } from "#src/components/RoundButton.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { Segmented } from "#src/components/Segmented.tsx";
import { Failed, StateView } from "#src/components/StateView.tsx";
import { TimeBar } from "#src/components/TimeBar.tsx";
import { DeskItems, type ReadyFor } from "#src/event/DeskItems.tsx";
import { countdown } from "#src/event/shop-api.ts";
import { useClock } from "#src/event/use-clock.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { CodeCard } from "#src/my-qr/CodeCard.tsx";
import { ResetSheet } from "#src/my-qr/ResetSheet.tsx";
import { useBrightScreen } from "#src/my-qr/use-bright-screen.ts";
import { useFixedCode } from "#src/my-qr/use-fixed-code.ts";
import { useLiveCode } from "#src/my-qr/use-live-code.ts";
import { ProfileGate } from "#src/questify/ProfileGate.tsx";
import { QuestWatch } from "#src/seal/QuestWatch.tsx";

type Tab = "fixed" | "kiosk";

/** Leaving before the phone has said that it stays awake is no failure. */
const QUIET = { suppressDeactivateWarnings: true };

/** How long the server lets one live code stand (ADR-242). */
const LIVE_WINDOW_MS = 30_000;

/** The code a kiosk reads (T-309b), with the time it has left. */
function KioskCode({ toFixed }: Readonly<{ toFixed: () => void }>) {
  const { t } = useI18n();
  const [attempt, setAttempt] = useState(0);
  const live = useLiveCode(attempt);
  const other = { label: t("myQr.tab.fixed"), onPress: toFixed };
  if (live.kind === "offline")
    return (
      <Failed onRetry={() => setAttempt((n) => n + 1)} busy={false} size="section" second={other} />
    );
  if (live.kind === "off")
    return <StateView pose="wait" title={t("myQr.kioskOff")} action={other} size="section" alert />;
  if (live.kind === "loading")
    return <CodeCard code={null} label={t("myQr.kioskTab")} foot={<View style={s.noTime} />} />;
  return (
    <CodeCard
      code={live.code}
      label={t("myQr.kioskTab")}
      foot={<TimeBar endsAt={live.at + live.changesInMs} of={LIVE_WINDOW_MS} />}
    />
  );
}

/** How long the desk still has something ready for this code (ADR-151), by the second. */
function DeskTime({ until, aheadMs }: ReadyFor) {
  const { t } = useI18n();
  const time = countdown(until, useClock("second") + aheadMs);
  return (
    <AppText variant="title" style={s.time}>
      {t("souk.timeLeft", { time })}
    </AppText>
  );
}

/** What stands under the code: that it was changed, and the time the desk has for it. */
function UnderCode({ changed, ready }: Readonly<{ changed: boolean; ready: ReadyFor | null }>) {
  const { t } = useI18n();
  return (
    <>
      {ready === null ? null : <DeskTime {...ready} />}
      {changed ? (
        <AppText variant="label" accessibilityRole="alert">
          {t("myQr.resetDone")}
        </AppText>
      ) : null}
    </>
  );
}

/** The code an operator scans, and under it what the prize desk holds out (T-206). */
function FixedCode({
  code,
  again,
  changed,
}: Readonly<{
  code: string | null | undefined;
  again: () => Promise<void>;
  changed: boolean;
}>) {
  const { t } = useI18n();
  const { state } = usePlayer();
  const card = (ready: ReadyFor | null) =>
    code === null ? (
      <Failed onRetry={again} size="section" />
    ) : (
      <CodeCard
        code={code ?? null}
        label={t("myQr.title")}
        foot={changed || ready !== null ? <UnderCode changed={changed} ready={ready} /> : undefined}
      />
    );
  // The desk has things for a player only: asked for a visitor it would lead away from the way to sign in.
  return state.status === "signed_in" ? <DeskItems code={card} /> : card(null);
}

function Pages({ first }: Readonly<{ first: Tab }>) {
  const { t } = useI18n();
  const { state } = usePlayer();
  const me = state.status === "signed_in" ? state.me?.id : undefined;
  const [tab, setTab] = useState(first);
  const { code, again, taken } = useFixedCode(me);
  const [asks, setAsks] = useState(false);
  const [changed, setChanged] = useState(false);
  // In a queue, or in front of a kiosk, nobody touches the phone for a while, and its code is read from the glass.
  useKeepAwake(undefined, QUIET);
  useBrightScreen();
  const change =
    tab === "fixed" && typeof code === "string" ? (
      <RoundButton icon="refresh" label={t("myQr.reset")} onPress={() => setAsks(true)} />
    ) : undefined;
  return (
    <Screen title={t("myQr.title")} back scroll action={change}>
      <Segmented
        label={t("myQr.title")}
        choices={[
          { id: "fixed", label: t("myQr.tab.fixed") },
          { id: "kiosk", label: t("myQr.kioskTab") },
        ]}
        chosen={tab}
        onChoose={setTab}
      />
      {tab === "fixed" ? (
        <FixedCode code={code} again={again} changed={changed} />
      ) : (
        <KioskCode toFixed={() => setTab("fixed")} />
      )}
      <ResetSheet
        visible={asks}
        taken={taken}
        onClose={(done) => {
          setAsks(false);
          if (done) setChanged(true);
        }}
      />
    </Screen>
  );
}

/**
 * My QR (FR-306, ADR-137): the player's fixed code, which an operator scans at a station. Showing it only says who the
 * player is; prizes need the player's own confirmation, under the code (T-206). A code someone else saw can be changed
 * at once. For kiosks (T-309b) shows the live code a kiosk reads instead. Opened from a quest (`event`, `quest`) it falls
 * silent the moment the team has confirmed that quest, and its seal takes the page (PE-17). While it is open the screen is as
 * bright as the phone allows.
 */
export function MyQrScreen() {
  const { t } = useI18n();
  const { state } = usePlayer();
  const params = useLocalSearchParams<{ tab?: string; event?: string; quest?: string }>();
  if (state.status === "signed_out")
    return (
      <Screen title={t("myQr.title")} back scroll>
        <ProfileGate />
      </Screen>
    );
  return (
    <QuestWatch eventId={params.event} questId={params.quest}>
      <Pages first={params.tab === "kiosk" ? "kiosk" : "fixed"} />
    </QuestWatch>
  );
}

const s = StyleSheet.create({
  // The room of the line that runs down, so the card does not grow when the first code comes.
  noTime: { height: 8 },
  time: { fontSize: 24, lineHeight: 34, fontVariant: ["tabular-nums"] },
});
