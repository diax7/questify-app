import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { BackHandler } from "react-native";
import { outdated, type Outdated } from "#src/api/outdated.ts";
import { Moment } from "#src/components/Moment.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { addressNow, openUpdate, updateAtOnce } from "#src/platform/update.ts";

/**
 * The app, or the one page a refused build shows (FR-1735). It stands in place of every screen, so nothing under it, an
 * open sheet included, can cover it. The app reads its texts every 30 seconds (`useOverrides`), above this gate, so a
 * minimum that was set by mistake lets everyone back in without a tap.
 */
export function UpdateGate({ children }: Readonly<{ children: ReactNode }>) {
  const refusal = useSyncExternalStore(outdated.subscribe, outdated.current, outdated.current);
  return refusal === null ? children : <UpdateRequired refusal={refusal} />;
}

/** No screen is left to go back to. */
const leaveApp = () => BackHandler.exitApp();

export function UpdateRequired({ refusal }: Readonly<{ refusal: Outdated }>) {
  const { t } = useI18n();
  // Asked while this page is first drawn: once it stands, the router has no screen left and changes the address.
  const [address] = useState(addressNow);
  useEffect(() => updateAtOnce(refusal, address), [refusal, address]);
  return (
    <Moment tone="paper" onBack={leaveApp}>
      <StateView
        alert
        pose="point"
        title={t("me.updateTitle")}
        action={{ label: t("me.update"), onPress: () => void openUpdate(refusal, address) }}
      />
    </Moment>
  );
}
