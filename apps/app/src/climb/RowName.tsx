import type { StyleProp, TextStyle } from "react-native";
import {
  UNDER_LINE,
  inParts,
  nameLook,
  type NameLook,
  type NameRoom,
} from "#src/climb/name-look.ts";
import { AppText } from "#src/components/AppText.tsx";
import { isolatedName, nameRuns } from "#src/event/full-name.ts";
import { rowNames, type ShownRow } from "#src/event/ranking.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { platform } from "#src/platform/current.ts";

type Written = Readonly<{ text: string; look: NameLook }>;

/** Each name is isolated, so its own direction cannot reorder the row. */
function written(names: readonly string[], room: NameRoom, largest: number): Written {
  const look = nameLook(names.join(" · "), room, largest);
  const text = names.map((name) => isolatedName(look.parts ? inParts(name) : name)).join(" · ");
  return { text, look };
}

/** The names a row has room for: both where the event shows both and no part of them is broken, else the first. */
function writtenIn(names: readonly string[], room: NameRoom, largest: number): Written {
  const all = written(names, room, largest);
  return all.look.parts ? all : written(names.slice(0, 1), room, largest);
}

/** A line begins on the page's own side. In an Arabic app a phone reads "left" as that side, and a browser does not. */
const beginning = (rtl: boolean): TextStyle => ({
  textAlign: platform === "web" && rtl ? "right" : "left",
});

/**
 * A player's name as the event names players (FR-1842): `@username`, the full name, or both; "Hidden name" for one the
 * reader blocked (FR-1415). It is never cut: a long one gets smaller letters and more lines. The line runs the way its
 * first name does, so "@" stays in front in Arabic, and begins on the page's own side. `apart`: the second one stands
 * elsewhere.
 */
export function RowName({
  row,
  room,
  largest = 15,
  apart = false,
  style,
}: Readonly<{
  row: ShownRow;
  room: NameRoom;
  largest?: number;
  apart?: boolean;
  style?: StyleProp<TextStyle>;
}>) {
  const { t, rtl } = useI18n();
  const names = rowNames(row);
  const hidden = t("ranking.hiddenPlayer");
  const all = names === null ? [hidden] : [names.first, names.second ?? ""].filter((n) => n !== "");
  const { text, look } = writtenIn(apart ? all.slice(0, 1) : all, room, largest);
  return (
    <AppText
      variant="label"
      numberOfLines={look.lines}
      adjustsFontSizeToFit
      minimumFontScale={0.8}
      style={[
        { fontSize: look.size, lineHeight: look.line, ...UNDER_LINE },
        beginning(rtl),
        style,
        names !== null && { writingDirection: nameRuns(names.first) },
      ]}
    >
      {text}
    </AppText>
  );
}
