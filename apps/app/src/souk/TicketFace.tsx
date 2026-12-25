import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import type { LineIcon } from "#src/components/Row.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import type { Pictured } from "#src/souk/pictured.ts";
import { PrizePicture } from "#src/souk/PrizePicture.tsx";

/** Smaller on a small phone, where the words need the room. */
const pictureOf = (width: number): number => (width < 360 ? 50 : 64);

/** The piece a player keeps of a small ticket: the prize, its name, and one line about it. */
export function TicketFace({
  eventId,
  prize,
  used,
  icon,
  line,
}: Readonly<{
  eventId: string;
  prize: Pictured;
  used: boolean;
  icon?: LineIcon | undefined;
  /** The desk it waits at, or what became of it; empty when there is nothing to say. */
  line: string;
}>) {
  const { language } = useI18n();
  const picture = pictureOf(useWindowDimensions().width);
  return (
    <View style={s.face}>
      <View style={[s.photo, used && s.old]}>
        <PrizePicture eventId={eventId} prize={prize} width={picture} height={picture} />
      </View>
      <View style={s.words}>
        <AppText variant="label" numberOfLines={3} style={s.name}>
          {textIn(prize.name, language)}
        </AppText>
        {line === "" ? null : (
          <View style={s.line}>
            {icon === undefined ? null : (
              <Ionicons name={icon} size={14} color={used ? c.brassInk : c.gold} aria-hidden />
            )}
            <AppText muted numberOfLines={3} style={s.under}>
              {line}
            </AppText>
          </View>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  face: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, padding: 13 },
  photo: { overflow: "hidden", borderRadius: 11, borderWidth: 1, borderColor: "#E8BC7080" },
  old: { opacity: 0.72, borderColor: c.rule },
  words: { flex: 1, gap: 3 },
  name: { fontSize: 16, lineHeight: 23 },
  line: { flexDirection: "row", alignItems: "center", gap: 4 },
  under: { flex: 1, fontSize: 13, lineHeight: 19 },
});
