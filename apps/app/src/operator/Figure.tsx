import { formatNumber } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Bone } from "#src/motion/Skeleton.tsx";

/** Its place is kept while it is read; a dash says that it could not be. */
export type Amount = number | "reading" | "unknown";

/** One number of the shift, with its name under it. */
export function Figure({ value, name }: Readonly<{ value: Amount; name: string }>) {
  const { language } = useI18n();
  const said = typeof value === "number" ? formatNumber(value, language) : "–";
  return (
    <View accessible accessibilityLabel={`${name}: ${said}`} style={s.figure}>
      <View style={s.room}>
        {value === "reading" ? (
          <Bone width={38} height={22} radius={8} />
        ) : (
          <AppText variant="display" maxFontSizeMultiplier={1.4} style={s.number}>
            {said}
          </AppText>
        )}
      </View>
      <AppText variant="label" muted maxFontSizeMultiplier={1.4} style={s.name}>
        {name}
      </AppText>
    </View>
  );
}

const s = StyleSheet.create({
  figure: { flex: 1, alignItems: "flex-start", gap: 2 },
  room: { minHeight: 42, justifyContent: "center" },
  number: { fontSize: 30, lineHeight: 42 },
  name: { fontSize: 14, lineHeight: 20 },
});
