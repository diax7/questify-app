import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { CodeForm } from "#src/home/CodeForm.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

/** The way into an event without the camera, on Home: an invitation, and the place for its code. */
export function CodeEntry() {
  const { t } = useI18n();
  return (
    <Card>
      <View style={s.head}>
        <Art name={IDEA_ART.invitation} size={52} />
        <AppText accessibilityRole="header" variant="title" style={s.title}>
          {t("trail.passport")}
        </AppText>
      </View>
      <CodeForm />
    </Card>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: { flex: 1 },
});
