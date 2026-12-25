import { EXPEDITION as c, formatNumber } from "@questify/shared";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { Meter } from "#src/components/Meter.tsx";
import { useTone } from "#src/components/Tone.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

/** What a player still has to earn for a prize: the exact number, and under it the way there, which only shows what it says. */
export function ToGo({
  price,
  missing,
  slim = false,
  children,
}: Readonly<{
  price: number;
  missing: number;
  /** For a row a list draws again and again: a thinner track that comes with its value in it. */
  slim?: boolean;
  /** What stands before the number, such as the price. */
  children?: ReactNode;
}>) {
  const { t, language } = useI18n();
  const night = useTone() === "night";
  return (
    <View style={s.way}>
      <View style={s.line}>
        {children}
        <AppText variant="label" style={[s.left, night && s.night]}>
          {t("market.remaining", { count: formatNumber(missing, language) })}
        </AppText>
      </View>
      <View aria-hidden>
        <Meter
          value={price - missing}
          goal={price}
          label=""
          height={slim ? 6 : 10}
          settled={slim}
        />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  way: { gap: 6 },
  line: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  left: { flexShrink: 1, fontSize: 14, lineHeight: 20, color: c.brassInk },
  night: { color: c.gleam },
});
