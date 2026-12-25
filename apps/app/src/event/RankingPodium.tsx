import { EXPEDITION as c, formatNumber } from "@questify/shared";
import { useState } from "react";
import { Animated, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { rankArt } from "#src/art/meaning.ts";
import { Painted } from "#src/art/Painted.tsx";
import { Climbed } from "#src/climb/Climbed.tsx";
import { nameLook, type NameRoom } from "#src/climb/name-look.ts";
import { useRowPress } from "#src/climb/player-row.ts";
import { RowName } from "#src/climb/RowName.tsx";
import { Stone } from "#src/climb/Stone.tsx";
import { useLanding, type Landing } from "#src/climb/use-landing.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Avatar } from "#src/components/Avatar.tsx";
import { TextRoom } from "#src/components/TextRoom.tsx";
import { OnTone, useTone } from "#src/components/Tone.tsx";
import { MEDAL, podiumMetrics, podiumPlaces, rowNames, type ShownRow } from "#src/event/ranking.ts";
import { useI18n } from "#src/i18n/provider.tsx";

/** The words on a block grow with the phone's text size up to here, and the block with them. */
const LARGEST = 1.3;

/** How much of the top of a block one sees at night. */
const TREAD = 11;

/** The size of a name, the air at its sides, and between two blocks. */
const NAME = 14;
const AIR = 6;
const BETWEEN = 5;

/** How wide the words on a block may be, in a podium of this width, at the usual size of text. */
const wordsAcross = (width: number, scale: number): number =>
  ((width - 2 * BETWEEN) / 3 - 2 * AIR) / scale;

/** Whether one of the first three has a name that is not read in one line. */
const isLong = (top: readonly ShownRow[], width: number): boolean =>
  top.some((row) => {
    const { whole, lines } = nameLook(rowNames(row)?.first ?? "", { width, height: 20 }, NAME);
    return !whole || lines > 1;
  });

type Part = Readonly<{ row: ShownRow; block: number; room: NameRoom; climbed: number }>;

/** What stands on the block: the player's name, their score, and how far they came up. */
function Words({ row, room, climbed }: Omit<Part, "block">) {
  const { language } = useI18n();
  return (
    <View style={s.words}>
      <RowName row={row} room={room} largest={NAME} style={s.name} />
      <View style={s.score}>
        {row.score === null ? null : (
          <AppText variant="label" numberOfLines={1} style={s.number}>
            {formatNumber(row.score, language)}
          </AppText>
        )}
        <Climbed places={climbed} />
      </View>
    </View>
  );
}

/** The stone of a block: the player's own has a lantern before it, the others take the light of the gate from above. */
function LitStone({ height, own }: Readonly<{ height: number; own: boolean }>) {
  return (
    <>
      <Stone laid="uncut" height={height} tread={TREAD} lit={own} />
      {own ? null : <Painted name="light-road" style={[s.lamplight, FALLS]} />}
    </>
  );
}

/** Stone at night, sand on a card; the player's own is the lit one. */
function Block({ row, block, ...words }: Part) {
  const night = useTone() === "night";
  const lit = row.isMe;
  return (
    <View style={[s.block, { height: block }, night ? s.atNight : [s.sand, lit && s.mine]]}>
      {night ? <LitStone height={block} own={lit} /> : null}
      <OnTone tone={night && !lit ? "night" : "paper"}>
        <Words row={row} {...words} />
      </OnTone>
    </View>
  );
}

/** What a block throws on the terrace before it. */
const Shadow = ({ shown }: Readonly<{ shown: Animated.Value }>) => (
  <Animated.View style={[s.shadow, { opacity: shown }]}>
    <Painted name="light-out" style={s.whole} />
  </Animated.View>
);

/** One of the three: the face on its block, and the medal on the edge between them, which says their place first. */
function Place({
  face,
  landing,
  ...part
}: Part & Readonly<{ face: number; landing: Landing[number] }>) {
  const { row, block } = part;
  const { role, label, said, open } = useRowPress(row);
  const night = useTone() === "night";
  const medal = rankArt(row.rank);
  const rise = landing.block.interpolate({ inputRange: [0, 1], outputRange: [block + 6, 0] });
  const drop = landing.face.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] });
  const shown = landing.face.interpolate({
    inputRange: [0, 0.4],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });
  return (
    <Pressable
      accessible
      accessibilityRole={role}
      accessibilityLabel={label}
      onPress={open}
      style={({ pressed }) => [s.place, pressed && !row.hidden && s.pressed]}
    >
      {medal === null ? null : (
        <Animated.View
          pointerEvents="none"
          role={said === undefined ? undefined : "img"}
          aria-label={said?.place}
          style={[
            s.medal,
            { bottom: block - MEDAL / 2, opacity: shown, transform: [{ translateY: drop }] },
          ]}
        >
          <Art name={medal} size={MEDAL} />
        </Animated.View>
      )}
      <Animated.View style={{ opacity: shown, transform: [{ translateY: drop }] }}>
        <Avatar name={row.avatar} username={row.username} size={face} equipment={row.equipment} />
      </Animated.View>
      {night ? <Shadow shown={landing.block} /> : null}
      <View style={[s.ground, { height: block }]}>
        <Animated.View style={{ transform: [{ translateY: rise }] }}>
          <Block {...part} />
        </Animated.View>
      </View>
    </Pressable>
  );
}

/**
 * The first three on their blocks (FR-1832), in `height` points: second on one side of first and third on the other. A
 * place nobody holds yet is left empty, so the others keep theirs. `rises` lets them take their places in front of the
 * player; `climbed` is how many places the player themselves came up since they last looked.
 */
export function Podium({
  top,
  height,
  withScores,
  rises = false,
  climbed = 0,
}: Readonly<{
  top: readonly ShownRow[];
  height: number;
  withScores: boolean;
  rises?: boolean;
  climbed?: number;
}>) {
  const { fontScale, width: window } = useWindowDimensions();
  const scale = Math.min(LARGEST, Math.max(1, fontScale));
  // The first guess is a page of a phone; it is known as soon as the podium stands.
  const [wide, setWide] = useState(Math.min(560, window - 28));
  const across = wordsAcross(wide, scale);
  const long = isLong(top, across);
  const up = top.some((row) => row.isMe) ? climbed : 0;
  // How far the player came up stands where the scores do, also in an event that shows places only.
  const { first, beside, blocks, name } = podiumMetrics(height, withScores || up > 0, {
    scale,
    long,
  });
  const landing = useLanding(rises);
  return (
    <TextRoom most={LARGEST}>
      <View
        accessibilityRole="summary"
        onLayout={({ nativeEvent }) => setWide(nativeEvent.layout.width)}
        style={[s.podium, { height }]}
        testID="ranking-podium"
      >
        {podiumPlaces(top).map((row, slot) => {
          const own = landing[slot];
          if (row === undefined || own === undefined)
            return <View key={`empty:${slot}`} style={s.place} />;
          return (
            <Place
              key={row.key}
              row={row}
              face={slot === 1 ? first : beside}
              block={blocks[slot] ?? 0}
              room={{ width: across, height: name / scale }}
              landing={own}
              climbed={row.isMe ? up : 0}
            />
          );
        })}
      </View>
    </TextRoom>
  );
}

/** Brightest at the upper edge of a block, and gone at its foot. */
const FALLS = { top: "-80%", height: "180%" } as const;

const s = StyleSheet.create({
  podium: { flexDirection: "row", alignItems: "flex-end", gap: BETWEEN },
  // Every place has the same width, so a long name stays inside its own column.
  place: { flex: 1, alignItems: "center", justifyContent: "flex-end" },
  pressed: { opacity: 0.75 },
  // It comes up from the ground, so nothing of it is seen below.
  ground: { alignSelf: "stretch", overflow: "hidden" },
  block: { borderTopLeftRadius: 7, borderTopRightRadius: 7, overflow: "hidden" },
  atNight: { backgroundColor: c.coffee },
  sand: { backgroundColor: c.sand, borderTopWidth: 5, borderColor: c.edge },
  mine: { backgroundColor: c.gleam, borderColor: c.gold },
  words: {
    ...StyleSheet.absoluteFill,
    top: MEDAL / 2,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: AIR,
  },
  name: { textAlign: "center" },
  score: { flexDirection: "row", alignItems: "center", gap: 5 },
  number: { fontSize: 15, lineHeight: 20, fontVariant: ["tabular-nums"] },
  medal: { position: "absolute", zIndex: 1 },
  lamplight: { position: "absolute", start: "-14%", width: "128%" },
  shadow: { position: "absolute", bottom: -9, start: "-9%", width: "118%", height: 26 },
  whole: { width: "100%", height: "100%" },
});
