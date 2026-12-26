import { EXPEDITION as c, type MessageKey } from "@questify/shared";
import { CameraView } from "expo-camera";
import { useKeepAwake } from "expo-keep-awake";
import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import type { Pose } from "#src/art/Guide.tsx";
import type { CameraState } from "#src/components/camera-state.ts";
import { RoundButton } from "#src/components/RoundButton.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { useCamera, type Camera } from "#src/components/use-camera.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { platform } from "#src/platform/current.ts";

const QR = { barcodeTypes: ["qr"] } satisfies { barcodeTypes: ["qr"] };
/** In a browser without a wake lock there is nothing to let go of. */
const QUIET = { suppressDeactivateWarnings: true };

type Reads = Readonly<{
  /** Every code the camera sees, many times a second while it is held up: the screen decides what counts as a new one. */
  onRead: (code: string) => void;
}>;

/** The live picture. The phone stays awake as long as it is there. */
export function CameraPicture({
  camera,
  onRead,
  style,
}: Reads & Readonly<{ camera: Camera; style: StyleProp<ViewStyle> }>) {
  useKeepAwake(undefined, QUIET);
  return (
    <CameraView
      style={style}
      facing="back"
      enableTorch={camera.light === true}
      barcodeScannerSettings={QR}
      onBarcodeScanned={({ data }) => onRead(data)}
      onMountError={camera.didNotStart}
    />
  );
}

/** The light, for a code in the dark. There is none in a browser, or while the camera is off. */
export function LightButton({ camera }: Readonly<{ camera: Camera }>) {
  const { t } = useI18n();
  const { light, turnLight } = camera;
  if (light === undefined) return null;
  return (
    <RoundButton
      large
      icon={light ? "flashlight" : "flashlight-outline"}
      label={t(light ? "me.lightOff" : "me.lightOn")}
      selected={light}
      onPress={turnLight}
    />
  );
}

type Card = Readonly<{
  pose: Pose;
  title: MessageKey;
  way: MessageKey;
  /** What a press that changed nothing is answered with. */
  stillNo?: MessageKey;
}>;

/** Only what needs a person: a phone that was never asked shows its own question, with no card of ours before it. */
const CARDS: Readonly<Partial<Record<CameraState, Card>>> = {
  refused: {
    pose: "photo",
    title: "scanner.permissionTitle",
    // A phone asks once more. A browser may refuse without asking again, and no button of a page can open its settings:
    // whoever tried in vain is told where the camera is allowed.
    ...(platform === "web"
      ? { way: "common.retry", stillNo: "me.cameraBrowser" }
      : { way: "location.continue" }),
  },
  blocked: { pose: "photo", title: "scanner.permissionTitle", way: "scanner.openSettings" },
  broken: { pose: "photo", title: "me.cameraFailed", way: "common.retry" },
};

export const needsPerson = ({ state }: Camera): boolean => CARDS[state] !== undefined;

/** The camera is refused, blocked or did not start: one picture, one title, and the one way on. */
export function CameraCard({
  camera,
  size,
}: Readonly<{ camera: Camera; size: "page" | "section" }>) {
  const { t } = useI18n();
  const card = CARDS[camera.state];
  if (card === undefined) return null;
  const { stillNo } = card;
  return (
    <StateView
      size={size}
      pose={card.pose}
      title={t(card.title)}
      answer={stillNo === undefined ? undefined : { text: t(stillNo), times: camera.noes }}
      action={{ label: t(card.way), onPress: camera.act, busy: camera.asking }}
    />
  );
}

/**
 * The camera as a part of a page: a frame that keeps its size while the camera wakes up, with the light in its corner. It
 * asks for the camera by itself. `children` lie over the picture. A page that is a scanner first is a `CameraPage`.
 */
export function CameraBox({
  on = true,
  onRead,
  height,
  children,
}: Reads &
  Readonly<{
    /** False while the page has nothing to read: the camera is off and its place is free. */
    on?: boolean;
    /** For a page that scrolls; without it the frame takes the room there is. */
    height?: number;
    children?: ReactNode;
  }>) {
  const camera = useCamera(on);
  if (!on) return null;
  if (needsPerson(camera)) return <CameraCard camera={camera} size="section" />;
  return (
    <View style={[s.box, height === undefined ? s.grows : { height }]}>
      {camera.state === "live" ? (
        <CameraPicture camera={camera} onRead={onRead} style={s.picture} />
      ) : null}
      {children}
      <View style={s.corner}>
        <LightButton camera={camera} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  box: {
    overflow: "hidden",
    borderRadius: 20,
    borderWidth: 2,
    borderColor: c.edge,
    backgroundColor: c.night,
  },
  grows: { flex: 1, maxHeight: 420 },
  picture: { flex: 1 },
  corner: { position: "absolute", top: 10, end: 10 },
});
