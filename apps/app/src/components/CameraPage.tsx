import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import type { ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText } from "#src/components/AppText.tsx";
import { CameraCard, CameraPicture, LightButton, needsPerson } from "#src/components/Camera.tsx";
import { SpinningCoin } from "#src/components/motion.tsx";
import { NightBar } from "#src/components/NightBar.tsx";
import { useBottomEdge } from "#src/components/PageBody.tsx";
import { PageHeader, type Back, type Pick as TitlePick } from "#src/components/PageHeader.tsx";
import { TextureLayer } from "#src/components/Realm.tsx";
import { useNothingOver } from "#src/components/sheet-count.ts";
import { SignalFrame, SignalStrip } from "#src/components/SignalStrip.tsx";
import { OnTone } from "#src/components/Tone.tsx";
import { useCamera, type Camera } from "#src/components/use-camera.ts";
import { PracticeStrip } from "#src/operator/PracticeStrip.tsx";

/** Said on a dark strip as wide as the frame, readable over any picture: a code is being checked, or was a wrong one. */
export type Notice = Readonly<{ text: string; look: "busy" | "wrong" }>;

type Props = Readonly<{
  title: string;
  /** Where Back leads; a camera behind a tab has none. */
  back?: Back;
  /** The title is one of several, such as the station: a tap opens the others. */
  pick?: TitlePick | undefined;
  /** Other round tools beside the light. */
  action?: ReactNode;
  /** A line about the whole page, such as `RehearsalStrip`. */
  strip?: ReactNode;
  /** False while there is nothing to read: a code is being checked, or no station is chosen. */
  on?: boolean;
  /** Every code the camera sees, many times a second while it is held up: the screen decides what counts as a new one. */
  onRead: (code: string) => void;
  /** A code was read: the corners turn brass. */
  read?: boolean;
  /** What stands in the picture's place while the camera has nothing to do, such as no connection. */
  instead?: ReactNode;
  /** One line under the frame, read out at once: this is not a Questify code. The frame does not move for it. */
  notice?: string | Notice | null | undefined;
  /** What stands under the thumb: another way to do it, today's count. */
  children?: ReactNode;
  /** What covers it all for a moment, such as a result. The camera reads on under it. */
  cover?: ReactNode;
}>;

/**
 * A page that is a camera (ADR-844): the picture fills the screen, Back and the title float over it, the light stands at
 * the end of their line. It asks for the camera by itself, and nothing opens by itself over it.
 */
export function CameraPage({ on = true, onRead, cover, instead, children, ...page }: Props) {
  const camera = useCamera(on);
  const edge = useBottomEdge();
  useNothingOver();
  return (
    <View style={s.page}>
      <NightBar />
      <TextureLayer name="dusk" />
      {camera.state === "live" ? (
        <CameraPicture camera={camera} onRead={onRead} style={StyleSheet.absoluteFill} />
      ) : null}
      <OnTone tone="night">
        {/* Under a cover a screen reader finds nothing: what is said there is all there is. */}
        <View aria-hidden={cover !== undefined && cover !== null} style={s.fill}>
          <SignalFrame>
            <Band {...page} camera={camera} />
            <Middle
              camera={camera}
              instead={instead}
              read={page.read === true}
              notice={page.notice}
            />
            {children === undefined || children === null ? null : (
              <View style={[s.dark, s.thumb, { paddingBottom: 14 + edge }]}>
                <View style={[s.inside, s.stack]}>{children}</View>
              </View>
            )}
          </SignalFrame>
        </View>
        {cover}
      </OnTone>
    </View>
  );
}

/** Over the top of the picture, dark enough for its words on any picture. */
function Band({
  title,
  back,
  pick,
  action,
  strip,
  camera,
}: Pick<Props, "title" | "back" | "pick" | "action" | "strip"> & Readonly<{ camera: Camera }>) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={[s.dark, s.band, { paddingTop: top + 6 }]}>
      <View style={s.inside}>
        <View style={s.stack}>
          <PageHeader
            fine
            title={title}
            back={back}
            pick={pick}
            action={
              <>
                {action}
                <LightButton camera={camera} />
              </>
            }
          />
          <PracticeStrip />
          {strip}
        </View>
        <SignalStrip />
      </View>
    </View>
  );
}

function Said({ notice, side }: Readonly<{ notice: string | Notice; side: number }>) {
  if (typeof notice === "string")
    return (
      <View accessibilityRole="alert" style={s.notice}>
        <OnTone tone="paper">
          <AppText variant="label" style={s.centre}>
            {notice}
          </AppText>
        </OnTone>
      </View>
    );
  const wrong = notice.look === "wrong";
  return (
    <View
      accessibilityRole="alert"
      style={[s.sign, { minWidth: side, backgroundColor: (wrong ? refused : lost).ground }]}
    >
      {wrong ? (
        <Ionicons name="close" size={24} color={c.cream} aria-hidden />
      ) : (
        <SpinningCoin size={20} />
      )}
      <AppText variant="label" maxFontSizeMultiplier={1.4} style={s.loud}>
        {notice.text}
      </AppText>
    </View>
  );
}

function Middle({
  camera,
  instead,
  read,
  notice,
}: Readonly<{ camera: Camera; read: boolean }> & Pick<Props, "instead" | "notice">) {
  const { width, height } = useWindowDimensions();
  const side = Math.round(Math.min(width - 96, height * 0.42, 300));
  const said =
    notice === undefined || notice === null ? null : <Said notice={notice} side={side} />;
  if (instead !== undefined || needsPerson(camera))
    return (
      <View style={s.middle}>
        {instead ?? <CameraCard camera={camera} size="page" />}
        {said}
      </View>
    );
  return (
    <View style={s.middle}>
      <View>
        <Finder read={read} side={side} />
        {said === null ? null : <View style={s.hangs}>{said}</View>}
      </View>
    </View>
  );
}

const { lost, refused } = c.result;

const CORNERS = [
  { top: 0, start: 0 },
  { top: 0, end: 0 },
  { bottom: 0, start: 0 },
  { bottom: 0, end: 0 },
] as const;

/** Four corners where the code belongs, with a dark edge, so they stand out on any picture. */
function Finder({ read, side }: Readonly<{ read: boolean; side: number }>) {
  return (
    <View pointerEvents="none" style={{ width: side, height: side }}>
      {CORNERS.map((corner, index) => (
        <View key={index} style={[s.corner, corner]}>
          <View style={[s.frame, corner, { width: side - 4, height: side - 4 }, read && s.read]} />
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.night },
  fill: { flex: 1 },
  dark: { backgroundColor: "#0F2621D1" },
  band: { paddingBottom: 8, paddingHorizontal: 18 },
  inside: { width: "100%", maxWidth: 820, alignSelf: "center" },
  stack: { gap: 10 },
  middle: { flex: 1, alignItems: "center", justifyContent: "center", gap: 18, padding: 18 },
  thumb: {
    paddingTop: 14,
    paddingHorizontal: 18,
    borderTopStartRadius: 24,
    borderTopEndRadius: 24,
  },
  notice: {
    maxWidth: 420,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: c.ivory,
    borderWidth: 1,
    borderColor: c.edge,
  },
  centre: { textAlign: "center" },
  // Wider than the frame, so a long line has room, and out of the page's own order.
  hangs: {
    position: "absolute",
    top: "100%",
    start: -36,
    end: -36,
    marginTop: 12,
    alignItems: "center",
  },
  sign: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    minHeight: 48,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 16,
  },
  loud: { flexShrink: 1, fontSize: 18, lineHeight: 26 },
  // Each corner is a window onto the whole frame.
  corner: { position: "absolute", width: 50, height: 50, overflow: "hidden" },
  frame: {
    position: "absolute",
    margin: 2,
    borderWidth: 4,
    borderRadius: 24,
    borderColor: c.cream,
    boxShadow: "0 0 0 2px #0F262180, inset 0 0 0 2px #0F262180",
  },
  read: { borderColor: c.gold },
});
