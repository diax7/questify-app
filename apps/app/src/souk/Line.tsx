import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { InfoTip } from "#src/components/InfoTip.tsx";
import { RoundButton } from "#src/components/RoundButton.tsx";
import type { LineIcon } from "#src/components/Row.tsx";
import { useTone } from "#src/components/Tone.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { useDeskPin, useDeskWords, type Desk } from "#src/souk/desk.ts";

/** One thing to know about a prize or its ticket: a line icon and its words. */
export function Line({
  icon,
  words,
  info,
  end,
  fine = false,
}: Readonly<{
  icon: LineIcon;
  words: string;
  /** What is behind the info button beside it. */
  info?: string | undefined;
  end?: ReactNode;
  /** In small print, for a date. */
  fine?: boolean;
}>) {
  const night = useTone() === "night";
  const text = (
    <AppText {...(fine ? { maxFontSizeMultiplier: 1.4 } : {})} style={fine ? s.fine : s.words}>
      {words}
    </AppText>
  );
  return (
    <View style={s.line}>
      <Ionicons name={icon} size={19} color={night ? c.gold : c.brassInk} aria-hidden />
      <View style={s.fill}>
        {info === undefined ? (
          text
        ) : (
          <InfoTip info={info} subject={words}>
            {text}
          </InfoTip>
        )}
      </View>
      {end}
    </View>
  );
}

/** The prize desk (FR-505): where it stands, with the way to it on the map, and whether somebody is there now. */
export function DeskLines({ desk, now }: Readonly<{ desk: Desk; now: number }>) {
  const { t } = useI18n();
  const { place, open, hours } = useDeskWords(desk, now);
  const show = useDeskPin(desk);
  return (
    <>
      {place === "" ? null : (
        <Line
          icon="location-outline"
          words={place}
          end={
            show === undefined ? null : (
              <RoundButton
                icon="map-outline"
                label={t("agenda.showPlace", { place })}
                onPress={show}
              />
            )
          }
        />
      )}
      {open === null ? null : (
        <Line icon="hourglass-outline" words={open} info={hours ?? undefined} />
      )}
    </>
  );
}

const s = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 28 },
  fill: { flex: 1 },
  words: { fontSize: 15, lineHeight: 23 },
  fine: { fontSize: 14, lineHeight: 21 },
});
