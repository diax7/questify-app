import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import { router, useIsFocused } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { keyValueStore } from "#src/api/app-session.ts";
import { ADD_EMAIL_SHOWN_KEY, offersAddEmail } from "#src/account/add-email.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { Button } from "#src/components/Controls.tsx";
import { InfoTip } from "#src/components/InfoTip.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

/**
 * The add-email invitation (FR-1817): shown once per sign-in on this phone to a phone-only player, on whichever home
 * the player sees first (the marker is a player key, cleared at sign-out). It is marked as shown when it appears, so
 * skipping, adding or leaving all count as the one time.
 */
export function AddEmailCard() {
  const { t } = useI18n();
  const { state } = usePlayer();
  const me = state.status === "signed_in" ? state.me : undefined;
  const [visible, setVisible] = useState(false);
  // A home left mounted under another screen must not use up the one time (sign-in replaces it, the join card too).
  const focused = useIsFocused();

  useEffect(() => {
    if (!focused || !offersAddEmail(me, false)) {
      return;
    }
    void (async () => {
      const shown = await keyValueStore.getItem(ADD_EMAIL_SHOWN_KEY).catch(() => null);
      if (offersAddEmail(me, shown !== null)) {
        setVisible(true);
        await keyValueStore.setItem(ADD_EMAIL_SHOWN_KEY, "1").catch(() => undefined);
      }
    })();
  }, [focused, me]);

  if (!visible) {
    return null;
  }
  const title = t("addEmail.title");
  return (
    <Card>
      <View style={s.head}>
        <Ionicons name="mail-outline" size={24} color={c.pine} aria-hidden />
        <InfoTip info={t("addEmail.body")} subject={title}>
          <AppText variant="label">{title}</AppText>
        </InfoTip>
      </View>
      <Button
        label={t("account.addEmail")}
        onPress={() => {
          setVisible(false);
          router.push({ pathname: "/account", params: { channel: "email" } });
        }}
      />
      <Button kind="quiet" label={t("addEmail.skip")} onPress={() => setVisible(false)} />
    </Card>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
});
