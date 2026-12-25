import { toWesternDigits } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { codeChannels } from "#src/account/devices-flow.ts";
import type { Me } from "#src/auth/player.tsx";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import type { Channel } from "#src/auth/sign-in-flow.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Segmented } from "#src/components/Segmented.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

/** Where a code goes: the account's own number or address, which is shown and never asked for again. */
export function SendTo({
  identifiers,
  channel,
  onChoose,
}: Readonly<{
  identifiers: Me["identifiers"];
  channel: Channel;
  onChoose: (channel: Channel) => void;
}>) {
  const { t } = useI18n();
  const label = t("me.sendCodeTo");
  return (
    <View style={s.all}>
      <AppText variant="label">{label}</AppText>
      {codeChannels(identifiers).length > 1 ? (
        <Segmented
          label={label}
          choices={[
            { id: "phone", label: t("signIn.phone") },
            { id: "email", label: t("signIn.email") },
          ]}
          chosen={channel}
          onChoose={onChoose}
        />
      ) : null}
      <AppText variant="label" style={s.contact}>
        {isolatedLtr(toWesternDigits(identifiers[channel] ?? ""))}
      </AppText>
    </View>
  );
}

const s = StyleSheet.create({
  all: { gap: 10 },
  contact: { fontSize: 18, lineHeight: 28 },
});
