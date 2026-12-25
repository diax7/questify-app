import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import { Pressable, StyleSheet, View } from "react-native";
import { usePlayer } from "#src/auth/player.tsx";
import { PlaceMark, faceOn, onSeat } from "#src/climb/ClimbRow.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Avatar } from "#src/components/Avatar.tsx";
import { OnTone } from "#src/components/Tone.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

/** The player at the foot of the stairs, without points yet: their first quest is the way up. */
export function NoPlace({ seat, onStart }: Readonly<{ seat: number; onStart: () => void }>) {
  const { t, rtl } = useI18n();
  const { state } = usePlayer();
  const me = state.status === "signed_in" ? state.me : undefined;
  return (
    <OnTone tone="paper">
      <Pressable
        accessibilityRole="button"
        onPress={onStart}
        style={({ pressed }) => [onSeat(seat), pressed && s.pressed]}
      >
        <PlaceMark rank={null} seat={seat} />
        {me === undefined ? null : (
          <Avatar
            name={me.avatar}
            username={me.username}
            size={faceOn(seat, true)}
            equipment={me.equipment}
          />
        )}
        <View style={s.words}>
          <AppText variant="label" numberOfLines={1} style={s.name}>
            {t("eventHome.noRank")}
          </AppText>
        </View>
        <Ionicons
          name={rtl ? "chevron-back" : "chevron-forward"}
          size={20}
          color={c.coffee}
          aria-hidden
        />
      </Pressable>
    </OnTone>
  );
}

const s = StyleSheet.create({
  pressed: { opacity: 0.7 },
  words: { flex: 1 },
  name: { fontSize: 15, lineHeight: 20 },
});
