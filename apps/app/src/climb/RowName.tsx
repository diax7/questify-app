import type { StyleProp, TextStyle } from "react-native";
import {
  UNDER_LINE,
  inOneLine,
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

type Names = NonNullable<ReturnType<typeof rowNames>>;
type Runs = "ltr" | "rtl";
type Written = Readonly<{ text: string; look: NameLook; runs: Runs }>;

/** No digit of a username is smaller than this (QD-11). */
const LEAST = 12;

/** One name: it is isolated, so its own direction cannot reorder the row, and its line runs the way it does. */
function alone(name: string, room: NameRoom, largest: number): Written {
  const look = nameLook(name, room, largest);
  return { text: isolatedName(look.parts ? inParts(name) : name), look, runs: nameRuns(name) };
}

/** Both names where one line holds them, which runs the page's way; else the first, so that no line ends in a dot. */
function together({ first, second }: Names, room: NameRoom, largest: number, page: Runs): Written {
  const look =
    second === null ? null : inOneLine(`${first} · ${second}`, room.width, [largest, LEAST]);
  if (second === null || look === null || look.line > room.height)
    return alone(first, room, largest);
  return { text: `${isolatedName(first)} · ${isolatedName(second)}`, look, runs: page };
}

/** A line begins on the page's own side. In an Arabic app a phone reads "left" as that side, and a browser does not. */
const beginning = (rtl: boolean): TextStyle => ({
  textAlign: platform === "web" && rtl ? "right" : "left",
});

/**
 * A player's name as the event names players (FR-1842): `@username`, the full name, or both; "Hidden name" for one the
 * reader blocked (FR-1415). It is never cut: a long one gets smaller letters and more lines. "@" stays in front in
 * Arabic, and the line begins on the page's own side. `apart`: the second one stands elsewhere.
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
  const names = rowNames(row) ?? { first: t("ranking.hiddenPlayer"), second: null };
  const { text, look, runs } = apart
    ? alone(names.first, room, largest)
    : together(names, room, largest, rtl ? "rtl" : "ltr");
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
        { writingDirection: runs },
      ]}
    >
      {text}
    </AppText>
  );
}
