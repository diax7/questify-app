import { EXPEDITION as c } from "@questify/shared";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { Animated, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Art } from "#src/art/Art.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { OnTone } from "#src/components/Tone.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { nativeDriver } from "#src/motion/timing.ts";
import { usePresence } from "#src/motion/use-presence.ts";
import type { Notice } from "#src/questify/use-notices.ts";
import { useAloud } from "#src/souk/aloud.ts";

/** Under this height the dock and the thumb need the lower half, so it comes from above. */
const LOW = 650;
/** Clear of the dock with its scan button, and of a page's own head. */
const OVER_DOCK = 96;
const UNDER_HEAD = 68;
const TRAVEL = 24;

/** Which line it shows, and the how-manieth: a second one that reads the same still arrives. While it leaves it keeps its words. */
function useShown(notice: Notice | undefined) {
  const [shown, setShown] = useState({ notice, turn: 0 });
  if (notice !== undefined && notice !== shown.notice) setShown({ notice, turn: shown.turn + 1 });
  return shown;
}

/** One line of news that came by itself, with its picture. It goes by itself too; a tap sends it away sooner. */
export function NoticeToast({
  notice,
  onDismiss,
}: Readonly<{ notice: Notice | undefined; onDismiss: () => void }>) {
  const { t } = useI18n();
  const { top, bottom } = useSafeAreaInsets();
  const low = useWindowDimensions().height < LOW;
  const { notice: shown, turn } = useShown(notice);
  useAloud(notice?.text ?? null);
  const { drawn, value } = usePresence(notice !== undefined, { native: nativeDriver });
  if (!drawn || shown === undefined) return null;
  const from = low ? -TRAVEL : TRAVEL;
  const translateY = value.interpolate({ inputRange: [0, 1], outputRange: [from, 0] });
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        s.place,
        low ? { top: top + UNDER_HEAD } : { bottom: bottom + OVER_DOCK },
        { opacity: value, transform: [{ translateY }] },
      ]}
    >
      <Pressable
        accessibilityRole="alert"
        accessibilityLabel={shown.text}
        accessibilityHint={t("common.close")}
        onPress={onDismiss}
        style={s.toast}
      >
        <Enter key={turn} rise={0} from={0.96} style={s.line}>
          <Art name={shown.art} size={38} />
          <OnTone tone="night">
            <AppText variant="label" style={s.text}>
              {shown.text}
            </AppText>
          </OnTone>
          <View aria-hidden>
            <Ionicons name="close" size={20} color={c.sand} />
          </View>
        </Enter>
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  place: { position: "absolute", start: 0, end: 0, alignItems: "center", paddingHorizontal: 14 },
  toast: {
    width: "100%",
    maxWidth: 430,
    minHeight: 58,
    justifyContent: "center",
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: c.gold,
    backgroundColor: c.night,
    boxShadow: "0 6px 24px #17080180",
  },
  line: { flexDirection: "row", alignItems: "center", gap: 11 },
  text: { flex: 1 },
});
