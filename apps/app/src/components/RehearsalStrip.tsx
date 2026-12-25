import { View } from "react-native";
import { Strip } from "#src/components/Strip.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

/**
 * The strip at the top of a rehearsal (ADR-080, OPERATOR_MODE §2.4): "Rehearsal: everything is erased at go-live."
 * Nothing else changes on the screen.
 */
export function RehearsalStrip({ shown }: Readonly<{ shown: boolean }>) {
  const { t } = useI18n();
  if (!shown) {
    return null;
  }
  return (
    <View accessibilityRole="summary">
      <Strip tone="rehearsal" label={t("rehearsal.strip")} />
    </View>
  );
}
