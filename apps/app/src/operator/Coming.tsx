import { StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { SpinningCoin } from "#src/components/motion.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

/** Something is on its way that has no outline yet: one mark in its place, full from the first frame on. */
export function Coming() {
  const { t } = useI18n();
  const words = t("common.loading");
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={words} style={s.coming}>
      <SpinningCoin size={32} />
      <AppText variant="label">{words}</AppText>
    </View>
  );
}

const s = StyleSheet.create({ coming: { alignItems: "center", gap: 12 } });
