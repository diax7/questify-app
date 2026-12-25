import { StyleSheet } from "react-native";
import { IDEA_ART } from "#src/art/meaning.ts";
import { deviceIcon, useDeviceWords, type DeviceWords } from "#src/account/device-words.ts";
import type { Device, DevicesState } from "#src/account/devices-flow.ts";
import { DevicesSheet } from "#src/account/DevicesSheet.tsx";
import { useDevices, type Devices } from "#src/account/use-devices.ts";
import { usePlayer, type Me } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Problem } from "#src/components/Controls.tsx";
import { Note } from "#src/components/Note.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { Failed } from "#src/components/StateView.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { ListSkeleton } from "#src/motion/Skeleton.tsx";
import { ProfileGate } from "#src/questify/ProfileGate.tsx";

/** One device. A tap on another one asks whether to sign it out; this one says that it is this one. */
function DeviceRow({
  device,
  words,
  onAsk,
}: Readonly<{ device: Device; words: DeviceWords; onAsk: () => void }>) {
  const { t } = useI18n();
  const signedIn = words.signedIn(device);
  // The server notes a use once a day: of the phone in the hand it could still say "yesterday".
  const facts = device.current ? [signedIn] : [words.lastUsed(device), signedIn];
  return (
    <Row
      icon={deviceIcon(device)}
      title={words.nameOf(device)}
      facts={
        <>
          {/* Never cut: these two lines are how a person knows whose device it is. */}
          {facts.map((fact) => (
            <AppText key={fact} muted style={s.fact}>
              {fact}
            </AppText>
          ))}
          {device.current ? <Tag tone="good" label={t("myDevices.thisDevice")} /> : null}
        </>
      }
      onPress={device.current ? undefined : onAsk}
    />
  );
}

/** What was done just now. */
function Done({ state }: Readonly<{ state: DevicesState }>) {
  const { t } = useI18n();
  return state.notice === null ? null : <Note alert art={IDEA_ART.done} text={t(state.notice)} />;
}

function List({ devices, choose, state }: Devices & Readonly<{ devices: readonly Device[] }>) {
  const { t } = useI18n();
  const words = useDeviceWords(devices);
  return (
    <>
      <Done state={state} />
      <Problem problem={state.step === "list" ? state.problem : null} />
      <Rows>
        {devices.map((device) => (
          <DeviceRow
            key={device.id}
            device={device}
            words={words}
            onAsk={() =>
              choose({
                kind: "one",
                id: device.id,
                name: words.nameOf(device),
                signedIn: words.signedIn(device),
              })
            }
          />
        ))}
      </Rows>
      {devices.some((device) => !device.current) ? (
        <Rows>
          <Row
            icon="log-out-outline"
            danger
            title={t("myDevices.signOutOthers")}
            onPress={() => choose({ kind: "others" })}
          />
        </Rows>
      ) : null}
    </>
  );
}

/** The list, which stays while it is read again; its outline the first time; a retry when it could not be read. */
function Read({ all }: Readonly<{ all: Devices }>) {
  if (all.state.step === "failed")
    return (
      <>
        <Done state={all.state} />
        <Failed onRetry={all.again} />
      </>
    );
  return all.devices === null ? <ListSkeleton rows={2} /> : <List {...all} devices={all.devices} />;
}

function Own({ me }: Readonly<{ me: Me }>) {
  const { t } = useI18n();
  const all = useDevices();
  return (
    <Screen title={t("myDevices.title")} back="/settings/account" scroll pull={all.pull}>
      <Read all={all} />
      <DevicesSheet devices={all} identifiers={me.identifiers} />
    </Screen>
  );
}

/**
 * Signed-in devices (T-810c, FR-140, ASVS V7.5.2): every phone where the account is signed in, this one first; sign out
 * of another or of all others, after a fresh code when this phone's sign-in is older than 10 minutes. This phone signs
 * out from the profile as before.
 */
export function DevicesScreen() {
  const { t } = useI18n();
  const { state } = usePlayer();
  const me = state.status === "signed_in" ? state.me : undefined;
  if (me !== undefined) return <Own me={me} />;
  return (
    <Screen title={t("myDevices.title")} back="/settings/account" scroll>
      <ProfileGate />
    </Screen>
  );
}

const s = StyleSheet.create({ fact: { fontSize: 14, lineHeight: 21 } });
