import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Meter } from "#src/components/Meter.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

/**
 * How many lanterns burn. It stands in the head of the page from the start, dark and without a number while the quests
 * are on their way (`total` 0), so nothing below it moves when they come. The bar moves only when a lantern is lit.
 */
export function Lit({ done, total }: Readonly<{ done: number; total: number }>) {
  const { t } = useI18n();
  const known = total > 0;
  const count = known ? t("town.lit", { done, total }) : "";
  return (
    <View aria-hidden={!known} style={s.lit}>
      <Art name={done > 0 ? "lantern-lit" : "lantern-unlit"} size={28} />
      <View style={s.fill}>
        <Meter settled value={done} goal={Math.max(1, total)} label={count} />
      </View>
      {known ? (
        <AppText aria-hidden variant="label" maxFontSizeMultiplier={1.4} style={s.count}>
          {count}
        </AppText>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  lit: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 32 },
  fill: { flex: 1 },
  count: { fontSize: 15, lineHeight: 22 },
});
