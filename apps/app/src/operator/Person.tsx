import { StyleSheet, View } from "react-native";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Avatar } from "#src/components/Avatar.tsx";
import { isolatedName } from "#src/event/full-name.ts";
import type { ScannedPlayer } from "#src/operator/station.ts";

type Shown = Readonly<{ player: ScannedPlayer; row: boolean }>;

function Names({ player: { username, fullName }, row }: Shown) {
  return (
    <>
      <AppText
        variant="title"
        maxFontSizeMultiplier={1.2}
        style={row ? s.beside : [s.under, s.centre]}
      >
        {isolatedLtr(`@${username}`)}
      </AppText>
      {fullName === null ? null : (
        <AppText
          variant={row ? "label" : "title"}
          maxFontSizeMultiplier={1.2}
          style={row ? null : s.centre}
        >
          {isolatedName(fullName)}
        </AppText>
      )}
    </>
  );
}

/**
 * Who stands in front of the operator, large enough to compare with the phone across the table: under a result, or at
 * the top of a page as a `row`. There `about` stands right under the name, such as the quest whose points they are given.
 */
export function Person({
  player,
  row = false,
  about,
}: Readonly<{ player: ScannedPlayer; row?: boolean; about?: string | undefined }>) {
  return (
    <View style={row ? s.row : s.column}>
      <Avatar name={player.avatar} username={player.username} size={72} />
      <View style={row ? s.words : null}>
        <Names player={player} row={row} />
        {about === undefined ? null : (
          <AppText variant="label" style={s.about}>
            {about}
          </AppText>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  column: { alignItems: "center", gap: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 14 },
  words: { flex: 1 },
  under: { fontSize: 28, lineHeight: 38 },
  beside: { fontSize: 22, lineHeight: 32 },
  centre: { textAlign: "center" },
  about: { fontSize: 18, lineHeight: 27 },
});
