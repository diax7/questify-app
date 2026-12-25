import { formatNumber, type Language } from "@questify/shared";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { rankArt } from "#src/art/meaning.ts";
import { wordsWidth } from "#src/climb/climb-plan.ts";
import { CLIMBED_WIDE, Climbed } from "#src/climb/Climbed.tsx";
import {
  MARK,
  PLACE_MOST,
  SCORE_SIZE,
  markWidth,
  placeSize,
  placeWidth,
} from "#src/climb/columns.ts";
import { FaceLevel } from "#src/climb/FaceLevel.tsx";
import { UNDER_LINE, nameLook, type NameRoom } from "#src/climb/name-look.ts";
import { nextLook, type NextLook, type NextPlace } from "#src/climb/next-place.ts";
import { useRowPress } from "#src/climb/player-row.ts";
import { RowName } from "#src/climb/RowName.tsx";
import { ToNext } from "#src/climb/ToNext.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Avatar } from "#src/components/Avatar.tsx";
import { useTextRoom } from "#src/components/TextRoom.tsx";
import { OnTone } from "#src/components/Tone.tsx";
import { isolatedName } from "#src/event/full-name.ts";
import { rowNames, type ShownRow } from "#src/event/ranking.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { LevelBadge } from "#src/questify/LevelBadge.tsx";

/** From this height the words on a step have room for the title under the name, and for the username there from this one. */
const TITLE_FROM = 43;
const HANDLE_FROM = 31;
/** How high the line under a name is. */
const UNDER = 15;

/** How large a face is on a seat of this height. The player's own is a little larger. */
export const faceOn = (seat: number, own: boolean): number =>
  Math.min(42, seat - 7) + (own ? 3 : 0);

/** What stands at the start of a step: the medal of the first three, or the number of the place. */
export function PlaceMark({
  rank,
  seat,
  column = 0,
  said,
}: Readonly<{
  rank: number | null;
  seat: number;
  /** How wide the places beside it are, from `placeColumn`. It is never narrower than its own number. */
  column?: number;
  /** What it is called where a row is read by what stands in it. */
  said?: string | undefined;
}>) {
  const { language } = useI18n();
  const medal = rank === null ? null : rankArt(rank);
  const place = rank === null ? "–" : formatNumber(rank, language);
  const width = markWidth(Math.max(column, placeWidth(place)), useTextScale());
  return (
    <View
      role={said === undefined ? undefined : "img"}
      aria-label={said}
      style={[s.mark, { width }]}
    >
      {medal === null ? (
        <AppText
          variant="title"
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={PLACE_MOST}
          style={inHeading(placeSize(place))}
        >
          {place}
        </AppText>
      ) : (
        <Art name={medal} size={Math.min(MARK, seat - 7)} />
      )}
    </View>
  );
}

/** Everything on a seat stands in one line, before the front of its step. */
export const onSeat = (seat: number) =>
  ({ ...LINE, height: seat, paddingTop: Math.round(seat * 0.1) }) as const;

/** How wide the places and the scores of all rows are, from `placeColumn` and `scoreColumn`. */
export type Columns = Readonly<{ places: number; scores: number }>;

/** Where the player's own row stands: the next place, and whether they are on their step yet. */
type Way = Readonly<{ next: NextPlace | null; there: boolean }>;
const NOWHERE: Way = { next: null, there: true };

/** One player on their step: the place, the face, the name, the level, and the score unless the event shows places only. */
export function ClimbRow({
  row,
  seat,
  higher = 0,
  columns,
  place,
  climbed,
  way = NOWHERE,
}: Readonly<{
  row: ShownRow;
  /** How much of its step it takes: the same on all of them, so that all faces are as large. */
  seat: number;
  /** How much higher this one is. */
  higher?: number;
  columns: Columns;
  /** The place as it stands on the step now, while the player is still on their way up. */
  place: number;
  /** How many places the player came up; 0 while it has not been seen yet. */
  climbed: number;
  way?: Way;
}>) {
  const { role, label, said, open } = useRowPress(row, way.next);
  const beside = { row, seat, higher, columns, chip: climbed > 0 ? CLIMBED_WIDE : 0 };
  return (
    <OnTone tone={row.isMe ? "paper" : "night"}>
      <Pressable
        accessible
        accessibilityRole={role}
        accessibilityLabel={label}
        onPress={open}
        style={({ pressed }) => [onSeat(seat + higher), pressed && !row.hidden && s.pressed]}
      >
        <PlaceMark rank={place} seat={seat} column={columns.places} said={said?.place} />
        <Face row={row} size={faceOn(seat, row.isMe)} said={said?.level} />
        <Who {...beside} way={way}>
          <Climbed places={climbed} />
        </Who>
        <Score row={row} column={columns.scores} said={said?.level} />
      </Pressable>
    </OnTone>
  );
}

/** What may stand under a name, and from which room on: the username where the event shows both names, else the title worn. */
function secondOf(
  row: ShownRow,
  language: Language,
): Readonly<{ said: string; from: number }> | null {
  const second = rowNames(row)?.second ?? null;
  if (second !== null) return { said: isolatedName(second), from: HANDLE_FROM };
  const title = row.equipment?.title?.name[language];
  return title === undefined ? null : { said: title, from: TITLE_FROM };
}

/** It stands there where the step is high enough, and the name itself needs one line only. */
function underName(row: ShownRow, language: Language, room: NameRoom): string | null {
  const second = secondOf(row, language);
  if (second === null || room.height < second.from) return null;
  return nameLook(nameOf(row), room).lines === 1 ? second.said : null;
}

function useTextScale(): number {
  return Math.min(useTextRoom(), Math.max(1, useWindowDimensions().fontScale));
}

type Beside = Readonly<{
  row: ShownRow;
  seat: number;
  higher: number;
  columns: Columns;
  chip: number;
}>;

/** The room for the name between the place, the face, the level, the score and how far they came up. */
function useNameRoom({ row, seat, higher, columns: { places, scores }, chip }: Beside): NameRoom {
  const { width } = useWindowDimensions();
  const scale = useTextScale();
  const level = row.level === undefined || row.score === null ? 0 : LEVEL;
  const [mark, face] = [markWidth(places, scale), faceOn(seat, row.isMe)];
  const beside = [mark, face, level, scores * scale, chip].filter((wide) => wide > 0);
  const taken = beside.reduce((sum, wide) => sum + wide + LINE.gap, 2 * LINE.paddingHorizontal);
  return { width: (wordsWidth(width) - taken) / scale, height: (seat + higher - 3) / scale };
}

const nameOf = (row: ShownRow): string => rowNames(row)?.first ?? "";

/** What is missing to the next place, as it fits under the name; null where nothing is said. */
function useNext(
  { row, room }: Readonly<{ row: ShownRow; room: NameRoom }>,
  next: NextPlace | null,
): Readonly<{ words: string; look: NextLook }> | null {
  const { t, language } = useI18n();
  const scale = useTextScale();
  if (next === null) return null;
  const [points, place] = [next.points, next.place].map((many) => formatNumber(many, language));
  const words = t("town.toPlace", { points: points ?? "", place: place ?? "" });
  const look = nextLook(words, nameOf(row), room, scale);
  return look === null ? null : { words, look };
}

/** The name, and a second line under it: for the player's own what is missing to the next place, else the username or the title. */
function Who({ children, way, ...beside }: Beside & Readonly<{ children: ReactNode; way: Way }>) {
  const { row } = beside;
  const { language } = useI18n();
  const room = useNameRoom(beside);
  const next = useNext({ row, room }, way.next);
  const under = next === null ? underName(row, language, room) : null;
  const second = next?.look.line ?? (under === null ? 0 : UNDER);
  const left = { ...room, height: room.height - second };
  return (
    <View style={s.who}>
      <View style={s.name}>
        <RowName row={row} room={left} apart={under !== null} style={s.shrinks} />
        {children}
      </View>
      {next === null ? null : <ToNext {...next} there={way.there} />}
      {under === null ? null : (
        <AppText variant="label" muted={!row.isMe} numberOfLines={1} style={s.under}>
          {under}
        </AppText>
      )}
    </View>
  );
}

/** The level is a picture, which is decorative by itself. */
const Level = ({ said, children }: Readonly<{ said: string | undefined; children: ReactNode }>) => (
  <View role={said === undefined ? undefined : "img"} aria-label={said}>
    {children}
  </View>
);

type Told = Readonly<{ row: ShownRow; said: string | undefined }>;

/** The player's picture. In a row without a score the level lies on it: at the end of the row it would be read as one. */
const Face = ({ row, size, said }: Told & Readonly<{ size: number }>) => (
  <View>
    <Avatar name={row.avatar} username={row.username} size={size} equipment={row.equipment} />
    {row.level === undefined || row.score !== null ? null : (
      <Level said={said}>
        <FaceLevel level={row.level} />
      </Level>
    )}
  </View>
);

/** What a row ends with where the event shows scores: the level on its crest, and the score. */
function Score({ row: { level, score }, column, said }: Told & Readonly<{ column: number }>) {
  const { language } = useI18n();
  const width = column * useTextScale();
  if (score === null) return null;
  return (
    <>
      {level === undefined ? null : (
        <Level said={said}>
          <LevelBadge level={level} />
        </Level>
      )}
      <View style={[s.score, { width }]}>
        <AppText variant="label" numberOfLines={1} style={s.number}>
          {formatNumber(score, language)}
        </AppText>
      </View>
    </>
  );
}

const LINE = {
  flexDirection: "row",
  alignItems: "center",
  gap: 8,
  paddingHorizontal: 4,
} as const;
/** How wide the crest stands on it. */
const LEVEL = 30;

/** The heading font's digits stand high in their line. */
const inHeading = (size: number) =>
  ({
    fontSize: size,
    lineHeight: Math.round(size * 1.35),
    paddingTop: Math.round(size * 0.3),
  }) as const;

const s = StyleSheet.create({
  pressed: { opacity: 0.7 },
  mark: { alignItems: "center" },
  who: { flex: 1, justifyContent: "center" },
  name: { flexDirection: "row", alignItems: "center", gap: 6 },
  shrinks: { flexShrink: 1 },
  under: { fontSize: 12, lineHeight: UNDER, ...UNDER_LINE },
  // The numbers end in one line, whatever the direction.
  score: { alignItems: "flex-end" },
  number: { fontSize: SCORE_SIZE, lineHeight: 20, fontVariant: ["tabular-nums"] },
});
