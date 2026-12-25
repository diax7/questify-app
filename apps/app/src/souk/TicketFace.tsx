import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import type { LineIcon } from "#src/components/Row.tsx";
import { useSmallPhone } from "#src/components/small-phone.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import type { Pictured } from "#src/souk/pictured.ts";
import { PrizePicture } from "#src/souk/PrizePicture.tsx";
import { SEAL_BESIDE } from "#src/souk/Ticket.tsx";

/** The piece a player keeps of a small ticket: the prize, its name, and one line about it. */
export function TicketFace({
  eventId,
  prize,
  used,
  sealed,
  icon,
  line,
}: Readonly<{
  eventId: string;
  prize: Pictured;
  used: boolean;
  /** The desk's seal lies beside the words, over the torn edge. */
  sealed?: boolean;
  icon?: LineIcon | undefined;
  /** The desk it waits at, or what became of it; empty when there is nothing to say. */
  line: string;
}>) {
  const { language } = useI18n();
  // The words need the room more on a small phone.
  const small = useSmallPhone();
  const picture = small ? 48 : 64;
  return (
    <View style={[s.face, small && s.tight, sealed && s.sealed]}>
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
  tight: { gap: 10, padding: 11 },
  sealed: { paddingEnd: SEAL_BESIDE },
  photo: { overflow: "hidden", borderRadius: 11, borderWidth: 1, borderColor: "#E8BC7080" },
  old: { opacity: 0.72, borderColor: c.rule },
  words: { flex: 1, gap: 3 },
  name: { fontSize: 16, lineHeight: 23 },
  line: { flexDirection: "row", alignItems: "center", gap: 4 },
  under: { flex: 1, fontSize: 13, lineHeight: 19 },
});
