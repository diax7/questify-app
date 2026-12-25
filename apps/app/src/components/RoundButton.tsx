import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import { Pressable, StyleSheet } from "react-native";
import type { LineIcon } from "#src/components/Row.tsx";
import { useTone } from "#src/components/Tone.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

/** Its line icon. */
function Sign({
  icon,
  on,
  quiet,
  mirror,
}: Readonly<{ icon: LineIcon; on: boolean; quiet: boolean; mirror: boolean }>) {
  const { rtl } = useI18n();
  const night = useTone() === "night";
  const ink = on || (quiet && night) ? c.cream : c.ink;
  const style = mirror && rtl ? s.mirrored : null;
  return <Ionicons name={icon} size={quiet ? 18 : 22} color={ink} style={style} aria-hidden />;
}

/** The one round control at the edge of a page, a sheet or a picture: Back, Close, the light. `label` is all it says. */
export function RoundButton({
  icon,
  label,
  onPress,
  disabled = false,
  selected,
  large = false,
  quiet = false,
  mirror = false,
}: Readonly<{
  icon: LineIcon;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** For a control that stays on, such as the light. */
  selected?: boolean;
  /** 48 instead of 44, for a hand in the dark. */
  large?: boolean;
  /** Only its sign, for a small tool beside words. */
  quiet?: boolean;
  /** Its sign has a side people start to read at, such as a list, and turns around with the page. */
  mirror?: boolean;
}>) {
  const on = selected === true;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, ...(selected === undefined ? {} : { selected }) }}
      disabled={disabled}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [
        s.round,
        large && s.large,
        quiet && s.quiet,
        on && s.on,
        disabled && s.off,
        pressed && s.pressed,
      ]}
    >
      <Sign icon={icon} on={on} quiet={quiet} mirror={mirror} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  round: {
    width: 44,
    height: 44,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: c.ivory,
    borderWidth: 1,
    borderColor: c.rule,
  },
  large: { width: 48, height: 48 },
  quiet: { backgroundColor: "transparent", borderWidth: 0 },
  on: { backgroundColor: c.pine, borderColor: c.gold },
  off: { opacity: 0.45 },
  pressed: { transform: [{ scale: 0.94 }] },
  mirrored: { transform: [{ scaleX: -1 }] },
});
