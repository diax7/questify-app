import { useTheme } from "#src/theme/theme.tsx";
import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import { Pressable, StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import * as Haptics from "#src/platform/haptics.ts";

/** How far the button stands up from its bar, over the page behind it. */
export const RAISED = 20;

/** A transient action over the current destination, never a new selected tab. `off`: there is nothing to scan for. */
export function ScanButton({
  label,
  onPress,
  off = false,
}: Readonly<{ label: string; onPress: () => void; off?: boolean }>) {
  const {
    theme: { colors },
  } = useTheme();
  return (
    <View style={s.slot}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={off}
        onPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
          onPress();
        }}
        style={({ pressed }) => [s.press, pressed && s.down, off && s.off]}
      >
        <View style={s.rim}>
          <View style={[s.face, { backgroundColor: colors.primaryAction }]}>
            <Ionicons name="scan" size={36} color={colors.onPrimaryAction} />
            <View style={s.glyph}>
              <Ionicons name="qr-code" size={17} color={colors.onPrimaryAction} />
            </View>
          </View>
        </View>
        <AppText variant="label" style={s.label}>
          {label}
        </AppText>
      </Pressable>
    </View>
  );
}
const s = StyleSheet.create({
  slot: { flex: 1, alignItems: "center", justifyContent: "center", minWidth: 52 },
  press: { minHeight: 84, justifyContent: "center", alignItems: "center", gap: 3 },
  down: { transform: [{ translateY: 2 }, { scale: 0.94 }] },
  off: { opacity: 0.4 },
  rim: {
    width: 62,
    height: 62,
    backgroundColor: c.gold,
    borderRadius: 31,
    padding: 4,
    borderWidth: 1,
    borderColor: c.brassInk,
    boxShadow: "0 2px 0 #805221, 0 6px 14px #55320A45",
  },
  face: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 27,
    boxShadow: "inset 0 3px 4px #FFFFFF30",
  },
  glyph: { position: "absolute", alignItems: "center", justifyContent: "center" },
  label: { color: c.pine, fontSize: 12, lineHeight: 17 },
});
