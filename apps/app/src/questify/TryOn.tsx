import type { ProfileItem } from "@questify/shared";
import { useState, type ReactNode } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";
import type { Me } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { showing } from "#src/questify/dress.ts";
import { StageCard } from "#src/screens/CharacterStage.tsx";
import { stageRoom } from "#src/screens/stage-room.ts";

const WIDEST = 420;

/** What a screen reader is told of a picture that stands without words. */
const saying = (name: string) =>
  ({ accessible: true, accessibilityRole: "image", accessibilityLabel: name }) as const;

/**
 * Something a player has or can earn, on their own character on the stage, and under it its name. `lead` stands before
 * it. A title is on its plate there already, so without a lead it is not written twice.
 */
export function TryOn({
  item,
  me,
  lead,
}: Readonly<{ item: ProfileItem; me: Me; lead?: ReactNode }>) {
  const { language } = useI18n();
  const [width, setWidth] = useState(0);
  const measure = ({ nativeEvent }: LayoutChangeEvent) => setWidth(nativeEvent.layout.width);
  const name = item.name[language];
  const written = item.kind !== "title" || lead !== undefined;
  return (
    <View onLayout={measure} style={s.all}>
      {width === 0 ? null : (
        <View {...(written ? {} : saying(name))}>
          <StageCard
            room={stageRoom("close", Math.min(width, WIDEST))}
            look={{
              name: me.avatar,
              username: me.username,
              equipment: showing(me.equipment, [item]),
            }}
          />
        </View>
      )}
      {written ? (
        <View style={s.named}>
          {lead}
          <AppText variant="label" style={s.name}>
            {name}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  all: { gap: 10 },
  named: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  name: { flexShrink: 1, fontSize: 17, lineHeight: 26, textAlign: "center" },
});
