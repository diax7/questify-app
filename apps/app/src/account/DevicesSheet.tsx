import { useState } from "react";
import { CodeAnswer, CodeStep } from "#src/account/CodeStep.tsx";
import { codeChannels, type DevicesState } from "#src/account/devices-flow.ts";
import { SendTo } from "#src/account/SendTo.tsx";
import type { Devices } from "#src/account/use-devices.ts";
import type { Me } from "#src/auth/player.tsx";
import type { Channel } from "#src/auth/sign-in-flow.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Button, Problem } from "#src/components/Controls.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

type At<Step extends DevicesState["step"]> = Extract<DevicesState, { step: Step }>;

/** What the sheet says and lets a person do at each step. */
function useStep({ state, code, busy, end, sendCode }: Devices, identifiers: Me["identifiers"]) {
  const { t } = useI18n();
  // After the right code the same end is tried again: its question is back for that moment, and waits.
  const ends = busy || code.busy;
  const [chosen, setChosen] = useState<Channel>();
  const channel = chosen ?? codeChannels(identifiers)[0] ?? "phone";
  const ask = ({ target, problem }: At<"confirm">) => {
    const one = target.kind === "one";
    return {
      title: one
        ? t("myDevices.confirmOne", { device: target.name })
        : t("myDevices.confirmOthers"),
      body: one ? (
        <>
          <AppText muted>{target.signedIn}</AppText>
          <AppText>{t("myDevices.confirmOneBody")}</AppText>
        </>
      ) : null,
      footer: (
        <>
          <Problem problem={problem} />
          <Button
            label={t(one ? "myDevices.signOut" : "myDevices.afterYes")}
            busy={ends}
            onPress={end}
          />
        </>
      ),
    };
  };
  const prove = ({ sent, attemptsLeft, problem }: At<"reauth">) => ({
    title: t("myDevices.reauthTitle"),
    body:
      sent === null ? (
        <SendTo identifiers={identifiers} channel={channel} onChoose={setChosen} />
      ) : (
        <CodeStep code={code} sentTo={sent.sentTo} attemptsLeft={attemptsLeft} problem={problem} />
      ),
    footer:
      sent === null ? (
        <>
          <Problem problem={problem} />
          <Button label={t("signIn.sendCode")} busy={busy} onPress={() => sendCode(channel)} />
        </>
      ) : (
        <CodeAnswer code={code} />
      ),
  });
  if (state.step === "confirm") return ask(state);
  return state.step === "reauth" ? prove(state) : null;
}

/**
 * Asks before a device is signed out, and for a code when this phone's own sign-in is not fresh (FR-140). Closing it at
 * any step signs nothing out.
 */
export function DevicesSheet({
  devices,
  identifiers,
}: Readonly<{ devices: Devices; identifiers: Me["identifiers"] }>) {
  const step = useStep(devices, identifiers);
  return (
    <Sheet
      visible={step !== null}
      title={step?.title ?? ""}
      onClose={devices.cancel}
      busy={devices.busy || devices.code.busy}
      footer={step?.footer}
    >
      {step?.body}
    </Sheet>
  );
}
