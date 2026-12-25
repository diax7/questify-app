import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c, formatLocalDate, USERNAME_MAX } from "@questify/shared";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { usePlayer, type Me } from "#src/auth/player.tsx";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Button, Field, Problem } from "#src/components/Controls.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { ProfileGate } from "#src/questify/ProfileGate.tsx";
import { StageCard } from "#src/screens/CharacterStage.tsx";
import {
  nameChangeAllowed,
  nameOpensOn,
  nameWouldOpenOn,
  signedInMe,
} from "#src/screens/edit-profile.ts";
import { stageRoom } from "#src/screens/stage-room.ts";
import { useDeskColumn } from "#src/screens/StageDesk.tsx";
import { useNameEdit } from "#src/screens/use-name-edit.ts";
import { useUnsaved } from "#src/screens/use-unsaved.ts";

/** The stage is a picture here, no wider than on a phone. */
const WIDEST = 420;

/** From which day the name can be changed again: the one they have, or the one they are about to save. */
function Until({ day }: Readonly<{ day: string | null }>) {
  const { t, language } = useI18n();
  return (
    <View style={s.until}>
      <Ionicons
        name={day === null ? "lock-closed-outline" : "hourglass-outline"}
        size={18}
        color={c.leather}
        aria-hidden
      />
      <AppText muted style={s.day}>
        {day === null
          ? t("profile.nameLocked")
          : t("me.nameFrom", { date: formatLocalDate(day, language) })}
      </AppText>
    </View>
  );
}

/** The line under the field: a locked name says so, and a new one that is not saved yet says what saving it means. */
function NameNote({ me, fits }: Readonly<{ me: Me; fits: boolean }>) {
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  if (!nameChangeAllowed(me)) return <Until day={nameOpensOn(me, timeZone)} />;
  const day = fits ? nameWouldOpenOn(me, timeZone) : null;
  return day === null ? null : <Until day={day} />;
}

function NameEditor({ me }: Readonly<{ me: Me }>) {
  const { t } = useI18n();
  const { name, write, allowed, fits, ready, busy, problem, changed, save } = useNameEdit(me);
  const room = stageRoom("close", Math.min(useDeskColumn(), WIDEST));
  useUnsaved(changed);
  return (
    <Screen
      title={t("profile.edit")}
      back="/profile"
      scroll
      footer={
        allowed ? (
          <Button label={t("profile.save")} disabled={!ready} busy={busy} onPress={save} />
        ) : undefined
      }
    >
      <StageCard room={room} look={{ name: me.avatar, ...me }}>
        <AppText variant="display" maxFontSizeMultiplier={1.5} style={s.name}>
          {isolatedLtr(`@${name.trim() === "" ? me.username : name}`)}
        </AppText>
      </StageCard>
      <View style={s.box}>
        <Field
          label={t("signIn.username")}
          value={name}
          onChangeText={write}
          editable={allowed && !busy}
          maxLength={USERNAME_MAX}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          returnKeyType="done"
          onSubmitEditing={save}
        />
        <NameNote me={me} fits={fits} />
        <Problem problem={problem} />
      </View>
      <Rows>
        <Row
          icon="shirt-outline"
          title={t("locker.title")}
          onPress={() => router.push("/locker")}
        />
        <Row
          icon="heart-outline"
          title={t("interests.title")}
          onPress={() => router.push("/interests")}
        />
      </Rows>
    </Screen>
  );
}

/** Edit profile (FR-1702): a new name, seen under the player's own character while it is written. */
export function EditProfileScreen() {
  const { t } = useI18n();
  const { state } = usePlayer();
  const me = signedInMe(state);
  if (me !== undefined) return <NameEditor key={me.id} me={me} />;
  return (
    <Screen title={t("profile.edit")} back="/profile" scroll>
      <ProfileGate />
    </Screen>
  );
}

const s = StyleSheet.create({
  name: { fontSize: 24, lineHeight: 33, textAlign: "center" },
  box: { gap: 8 },
  until: { flexDirection: "row", alignItems: "center", gap: 8 },
  day: { flex: 1, fontSize: 15, lineHeight: 22 },
});
