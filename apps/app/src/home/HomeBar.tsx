import { EXPEDITION as c } from "@questify/shared";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { usePlayer } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Bell } from "#src/event/EventBar.tsx";
import { chip } from "#src/event/PurseChip.tsx";
import { StreakSheet } from "#src/home/StreakSheet.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { dailyStreakText } from "#src/streaks/daily-streak.ts";

/** How many days in a row the player has played, once there is one. The flame rests until today is played too. */
function StreakChip() {
  const { t, language } = useI18n();
  const { state } = usePlayer();
  const [open, setOpen] = useState(false);
  const streak = state.status === "signed_in" ? state.me?.dailyStreak : undefined;
  if (streak === null || streak === undefined || streak.days === 0) return null;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={dailyStreakText(streak, t, language).label}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [chip, pressed && s.pressed]}
      >
        <Art name="flame" size={25} style={streak.today ? undefined : s.resting} />
        <AppText variant="label" maxFontSizeMultiplier={1.4} style={s.ink}>
          {streak.days}
        </AppText>
      </Pressable>
      <StreakSheet streak={streak} visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

function SignIn() {
  const { t } = useI18n();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push("/sign-in")}
      style={({ pressed }) => [chip, s.wide, pressed && s.pressed]}
    >
      <AppText variant="label" maxFontSizeMultiplier={1.4} style={s.ink}>
        {t("signIn.start")}
      </AppText>
    </Pressable>
  );
}

/** The top of Home: Questify's own sign in the sky, how long the streak is and what is new, or the way to sign in. */
export function HomeBar() {
  const { state } = usePlayer();
  return (
    <>
      <View accessible accessibilityRole="header" accessibilityLabel={c.name} style={s.sign}>
        <Art name="mark" size={34} />
        <AppText variant="display" maxFontSizeMultiplier={1.2} style={s.name}>
          {c.name}
        </AppText>
      </View>
      {state.status === "signed_out" ? <SignIn /> : null}
      {state.status === "signed_in" ? (
        <>
          <StreakChip />
          <Bell />
        </>
      ) : null}
    </>
  );
}

const s = StyleSheet.create({
  sign: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
  name: { fontSize: 20, lineHeight: 28 },
  ink: { color: c.ink },
  resting: { opacity: 0.42 },
  wide: { paddingHorizontal: 16 },
  pressed: { transform: [{ scale: 0.95 }] },
});
