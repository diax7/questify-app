import { createContext, useCallback, useContext, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { TextRoom } from "#src/components/TextRoom.tsx";
import { Directed } from "#src/i18n/Directed.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import type { Box } from "#src/trail/trail-path.ts";

/** The rows grow with the phone's text size up to here, and so do the words in them. */
export const LARGEST = 1.4;

const WidthContext = createContext(0);

/**
 * One row of the trail: a drawn scene as wide as the trail's column. Places in it count from the edge a person starts to
 * read at, so the road runs the other way round in Arabic while seals and coins stay as they are.
 */
export function Scene({
  width,
  height,
  children,
}: Readonly<{ width: number; height: number; children: ReactNode }>) {
  return (
    <WidthContext.Provider value={width}>
      <TextRoom most={LARGEST}>
        <Directed direction="ltr" style={[s.scene, { width, height }]}>
          {children}
        </Directed>
      </TextRoom>
    </WidthContext.Provider>
  );
}

/** Turns a box of the scene into its place on the screen. */
export function usePlace(): (box: Box) => ViewStyle {
  const width = useContext(WidthContext);
  const { rtl } = useI18n();
  return useCallback(
    (box) => ({
      position: "absolute",
      left: rtl ? width - box.x - box.width : box.x,
      top: box.y,
      width: box.width,
      height: box.height,
    }),
    [width, rtl],
  );
}

/** A part of the scene in its place, its content in the middle. `turned`: a picture that looks the other way. */
export function At({
  box,
  turned = false,
  style,
  children,
}: Readonly<{
  box: Box;
  turned?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}>) {
  const place = usePlace();
  return (
    <View
      pointerEvents="none"
      style={[place(box), s.middle, turned && s.turned, style]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {children}
    </View>
  );
}

/** Words in the scene, which read in their own direction. */
export function Words({
  box,
  style,
  children,
}: Readonly<{ box: Box; style?: StyleProp<ViewStyle>; children: ReactNode }>) {
  const place = usePlace();
  const { rtl } = useI18n();
  return (
    <Directed direction={rtl ? "rtl" : "ltr"} pointerEvents="box-none" style={[place(box), style]}>
      {children}
    </Directed>
  );
}

const s = StyleSheet.create({
  scene: { alignSelf: "center" },
  middle: { alignItems: "center", justifyContent: "center" },
  turned: { transform: [{ scaleX: -1 }] },
});
