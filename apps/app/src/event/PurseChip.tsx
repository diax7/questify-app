import { EXPEDITION as c, formatNumber } from "@questify/shared";
import { Pressable, StyleSheet, View } from "react-native";
import { CurrencyIcon } from "#src/components/Amount.tsx";
import { CountingNumber } from "#src/components/motion.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

/** The one look of a chip in the event bar. */
export const chip = {
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "center",
  gap: 6,
  height: 44,
  paddingHorizontal: 10,
  borderRadius: 22,
  borderWidth: 1,
  borderColor: "#DBBE8FB0",
  backgroundColor: c.cream,
  boxShadow: "0 3px 10px #3A24101F",
} as const;

/**
 * What can be spent, counting to each new number: where earned points land. `useBalance(eventId)` says how much, or that
 * there is no shop. The event bar gives it `onPress`, the way to the points history; a moment that hides the bar, a sheet
 * and the history itself show it alone.
 */
export function PurseChip({
  balance,
  onPress,
}: Readonly<{ balance: number; onPress?: () => void }>) {
  const { t, language } = useI18n();
  const label = `${t("eventHome.balance")} ${formatNumber(balance, language)}`;
  const face = (
    <>
      <CurrencyIcon size={24} />
      <CountingNumber
        variant="label"
        style={s.ink}
        value={balance}
        format={(shown) => formatNumber(shown, language)}
      />
    </>
  );
  if (onPress === undefined)
    return (
      <View accessible accessibilityLabel={label} style={s.chip}>
        {face}
      </View>
    );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [s.chip, pressed && s.pressed]}
    >
      {face}
    </Pressable>
  );
}

const s = StyleSheet.create({
  chip,
  ink: { color: c.ink },
  pressed: { transform: [{ scale: 0.95 }] },
});
