import { AVATARS, EXPEDITION as c, type Avatar as AvatarName } from "@questify/shared";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import type { SignInState } from "#src/auth/sign-in-flow.ts";
import { Said } from "#src/auth/Said.tsx";
import { AVATAR_NAMES } from "#src/auth/suggest-name.ts";
import type { PlayerEntry } from "#src/auth/use-sign-in.ts";
import { Avatar } from "#src/components/Avatar.tsx";
import { Button, Field } from "#src/components/Controls.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Halo } from "#src/motion/Breathe.tsx";
import { Enter } from "#src/motion/Enter.tsx";

type Profile = Extract<SignInState, { step: "profile" }>;

/** The character as everybody will see it, standing in light. */
function Hero({ avatar, name }: Readonly<{ avatar: AvatarName; name: string }>) {
  const { height } = useWindowDimensions();
  const size = height < 700 ? 96 : 132;
  return (
    <View style={[s.hero, { height: size + 14 }]}>
      <Halo size={size + 14} color={c.gold} />
      <Enter key={avatar} rise={10}>
        <Avatar name={avatar} username={name} size={size} />
      </Enter>
    </View>
  );
}

/** The six characters as pictures; a screen reader hears their names. */
function Choice({ entry }: Readonly<{ entry: PlayerEntry }>) {
  const { t } = useI18n();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t("signIn.avatar")} style={s.choice}>
      {AVATARS.map((avatar) => {
        const chosen = avatar === entry.avatar;
        return (
          <Pressable
            key={avatar}
            accessibilityRole="radio"
            accessibilityLabel={t(AVATAR_NAMES[avatar])}
            accessibilityState={{ selected: chosen, checked: chosen }}
            onPress={() => entry.choose(avatar)}
            style={({ pressed }) => [s.one, chosen && s.chosen, pressed && s.pressed]}
          >
            <Avatar name={avatar} username={entry.name} size={44} />
          </Pressable>
        );
      })}
    </View>
  );
}

export function PlayerStep({ entry, state }: Readonly<{ entry: PlayerEntry; state: Profile }>) {
  const { t, language } = useI18n();
  const said = state.problem?.[language];
  return (
    <>
      <Hero avatar={entry.avatar} name={entry.name} />
      <Choice entry={entry} />
      <View>
        <Field
          label={t("signIn.username")}
          value={entry.name}
          onChangeText={entry.type}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          selectTextOnFocus
          returnKeyType="next"
        />
        <View style={s.another}>
          <Button kind="text" label={t("arrival.anotherName")} onPress={entry.another} />
        </View>
      </View>
      <Said words={state.aboutName === true ? said : undefined} />
      <Field
        label={t("signIn.birthYear")}
        value={entry.year}
        onChangeText={entry.typeYear}
        onSubmitEditing={entry.complete ? entry.create : undefined}
        keyboardType="number-pad"
        maxLength={4}
      />
      <Said words={state.aboutName === true ? undefined : said} />
    </>
  );
}

export function PlayerAnswer({ entry, busy }: Readonly<{ entry: PlayerEntry; busy: boolean }>) {
  const { t } = useI18n();
  return (
    <Button
      label={t("signIn.create")}
      disabled={!entry.complete}
      busy={entry.busy || busy}
      onPress={entry.create}
    />
  );
}

const s = StyleSheet.create({
  hero: { alignItems: "center", justifyContent: "center" },
  choice: { flexDirection: "row", justifyContent: "center", gap: 6 },
  one: {
    width: 52,
    height: 52,
    flexShrink: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 26,
    borderWidth: 2.5,
    borderColor: "transparent",
  },
  chosen: { borderColor: c.pine, backgroundColor: c.ivory },
  pressed: { transform: [{ scale: 0.94 }] },
  another: { position: "absolute", top: -12, end: 0 },
});
