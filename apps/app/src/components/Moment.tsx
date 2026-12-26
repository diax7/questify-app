import { EXPEDITION as c } from "@questify/shared";
import { useIsFocused } from "expo-router";
import { useCallback, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "#src/components/Controls.tsx";
import { NightBar } from "#src/components/NightBar.tsx";
import { PageBody, useBottomEdge } from "#src/components/PageBody.tsx";
import { TextureLayer } from "#src/components/Realm.tsx";
import { useNothingOver } from "#src/components/sheet-count.ts";
import { OnTone, type Tone } from "#src/components/Tone.tsx";
import { useAndroidBack } from "#src/platform/use-android-back.ts";

type MomentProps = Readonly<{
  tone?: Tone;
  /** A picture or a scene behind it all, to the edges; without it the paper or the night of the app. */
  backdrop?: ReactNode;
  /** A way past it, small, at the top end. */
  skip?: Readonly<{ label: string; onPress: () => void }> | undefined;
  /**
   * What stays in the line at the top, such as the purse that coins fly to. It floats: the page passes under it, so a light
   * in the middle of the page is not cut off there.
   */
  bar?: ReactNode;
  /**
   * How far under the phone's top edge the page begins, for one with much to show whose first picture has room beside the
   * line; without it the page begins under the line.
   */
  from?: number | undefined;
  /** The one action. */
  footer?: ReactNode;
  /** Keep it steady with `useCallback`. */
  onBack?: (() => void) | undefined;
  children: ReactNode;
}>;

function TopLine({
  bar,
  skip,
  pictured,
}: Pick<MomentProps, "bar" | "skip"> & Readonly<{ pictured: boolean }>) {
  const { top } = useSafeAreaInsets();
  return (
    <View
      pointerEvents="box-none"
      style={[s.top, { paddingTop: top + 6 }, bar !== undefined && s.floats]}
    >
      {bar}
      {skip === undefined ? null : <Button kind="text" strong={pictured} {...skip} />}
    </View>
  );
}

/**
 * One moment that has the whole screen (ADR-844): no header, its content in the middle, its one action at the bottom.
 * Android's Back does what `onBack` says, and leads back as always without it. Nothing opens by itself over it. A moment
 * over a running page is a `Sheet bare` with a `Moment` in it.
 */
export function Moment({
  tone = "night",
  backdrop,
  skip,
  bar,
  from = LINE,
  footer,
  onBack,
  children,
}: MomentProps) {
  const { top } = useSafeAreaInsets();
  const edge = useBottomEdge();
  const night = tone === "night";
  const looked = useIsFocused();
  const back = useCallback(() => {
    if (onBack === undefined || !looked) return false;
    onBack();
    return true;
  }, [onBack, looked]);
  useAndroidBack(back);
  useNothingOver();
  return (
    <View style={[s.page, night && s.night]}>
      {night ? <NightBar /> : null}
      {backdrop ?? <TextureLayer name={night ? "dusk" : "paper"} />}
      <OnTone tone={tone}>
        <TopLine bar={bar} skip={skip} pictured={backdrop !== undefined} />
        <View style={s.body}>
          <PageBody scroll footer={footer} sides={SIDE} edge={edge} bare={backdrop !== undefined}>
            <View style={[s.middle, bar !== undefined && { paddingTop: top + from }]}>
              {children}
            </View>
          </PageBody>
        </View>
      </OnTone>
    </View>
  );
}

const SIDE = 24;
/** The height of the line at the top. */
const LINE = 56;

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.paper },
  night: { backgroundColor: c.night },
  top: { minHeight: 52, alignItems: "flex-end", paddingHorizontal: SIDE - 6 },
  floats: { position: "absolute", top: 0, start: 0, end: 0, zIndex: 1 },
  body: { flex: 1, width: "100%", maxWidth: 560, alignSelf: "center", paddingHorizontal: SIDE },
  middle: { flexGrow: 1, justifyContent: "center", gap: 16 },
});
