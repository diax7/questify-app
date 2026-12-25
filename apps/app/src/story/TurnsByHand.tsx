import type { ReactNode } from "react";
import { Pressable, StyleSheet, View, type GestureResponderHandlers } from "react-native";
import { useI18n } from "#src/i18n/provider.tsx";

/** The air at a moment's sides, which a tap at the edge reaches through. */
const AIR = 24;

/**
 * The pages of a story turn under a finger that goes sideways, and with a tap on the outer third of either side. For a
 * screen reader only the way back is here: the button at the foot is the way on.
 */
export function TurnsByHand({
  swipe,
  first,
  last,
  tap,
  children,
}: Readonly<{
  swipe: GestureResponderHandlers;
  first: boolean;
  last: boolean;
  tap: (by: 1 | -1) => void;
  children: ReactNode;
}>) {
  const { t } = useI18n();
  return (
    <View style={s.page} {...swipe}>
      {last ? null : (
        <Pressable
          accessible={false}
          focusable={false}
          aria-hidden
          importantForAccessibility="no"
          onPress={() => tap(1)}
          style={[s.side, s.on]}
        />
      )}
      {first ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("common.back")}
          onPress={() => tap(-1)}
          style={[s.side, s.back]}
        />
      )}
      <View pointerEvents="none">{children}</View>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flexGrow: 1 },
  side: { position: "absolute", top: 0, bottom: 0, width: "38%" },
  on: { end: -AIR },
  back: { start: -AIR },
});
