import { View } from "react-native";
import { Strip } from "#src/components/Strip.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { useOptionalOperator } from "#src/operator/OperatorContext.tsx";

/**
 * "Practice: nothing is saved" (ADR-250, OPERATOR_MODE §3.4): shown at the top of every staff-mode screen while
 * practice mode is on, in words as well as colour. Outside staff mode there is no operator, and nothing shows.
 */
export function PracticeStrip() {
  const operator = useOptionalOperator();
  const { t } = useI18n();
  if (operator?.practice !== true) {
    return null;
  }
  return (
    <View accessibilityRole="summary">
      <Strip tone="practice" label={t("operator.practice.strip")} />
    </View>
  );
}
