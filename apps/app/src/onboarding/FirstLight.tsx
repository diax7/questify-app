import { EXPEDITION as c } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Breathe } from "#src/motion/Breathe.tsx";
import { beat } from "#src/motion/timing.ts";
import { useAfter } from "#src/motion/use-after.ts";
import { FIRST_LANTERN } from "#src/onboarding/story-stage.ts";

/**
 * What the splash screen shows, drawn by the app: the lit lantern on paper, in the same place and size, so nobody sees one
 * end and the other begin. Its light is alive when the phone needs a moment to know where to go.
 */
export function FirstLight() {
  const { t } = useI18n();
  const waits = useAfter(true, beat.turn);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t("common.loading")}
      style={s.page}
    >
      <Breathe active={waits}>
        <Art name="mark-lantern" size={FIRST_LANTERN} />
      </Breathe>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: c.paper },
});
