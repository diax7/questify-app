import type { ProfileItem } from "@questify/shared";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button, Problem } from "#src/components/Controls.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { useWear } from "#src/questify/use-wear.ts";
import { useAloud } from "#src/souk/aloud.ts";

/** Under what the player owns: put it on now, or that they wear it. */
export function WearButton({ items }: Readonly<{ items: readonly ProfileItem[] }>) {
  const { t } = useI18n();
  const { busy, problem, wear, wears } = useWear();
  const [pressed, setPressed] = useState(false);
  const worn = wears(items);
  useAloud(pressed && worn ? t("me.wearing") : null);
  if (worn)
    return (
      <View accessibilityRole={pressed ? "alert" : undefined} style={s.worn}>
        <Tag tone="good" icon="checkmark" label={t("me.wearing")} />
      </View>
    );
  return (
    <>
      <Problem problem={problem} />
      <Button
        label={t("me.wear")}
        busy={busy}
        onPress={() => {
          setPressed(true);
          wear(items);
        }}
      />
    </>
  );
}

const s = StyleSheet.create({
  // As high as the button whose place it takes.
  worn: { flexDirection: "row", justifyContent: "center", paddingVertical: 11 },
});
