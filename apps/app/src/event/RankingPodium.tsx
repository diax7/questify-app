import { EXPEDITION as c, formatNumber } from "@questify/shared";
import { useState } from "react";
import { Animated, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { rankArt } from "#src/art/meaning.ts";
import { Painted } from "#src/art/Painted.tsx";
import { Climbed } from "#src/climb/Climbed.tsx";
import { useRowPress } from "#src/climb/player-row.ts";
import { HANDLE, NAME, podiumNames } from "#src/climb/podium-names.ts";
import { RowName } from "#src/climb/RowName.tsx";
import { Stone } from "#src/climb/Stone.tsx";
import { useLanding, type Landing } from "#src/climb/use-landing.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Avatar } from "#src/components/Avatar.tsx";
import { TextRoom } from "#src/components/TextRoom.tsx";
import { OnTone, useTone } from "#src/components/Tone.tsx";
import { isolatedName } from "#src/event/full-name.ts";
import {
  MEDAL,
  MEDAL_OVER,
  podiumMetrics,
  podiumPlaces,
  rowNames,
  type PodiumMetrics,
  type ShownRow,
} from "#src/event/ranking.ts";
import { useI18n } from "#src/i18n/provider.tsx";

/** The words on a block grow with the phone's text size up to here, and the block with them. */
const LARGEST = 1.3;

/** How much of the top of a block one sees at night. */
const TREAD = 11;

/** The edge of a block on a card, which its words begin under. */
const EDGE = 5;

/** The air at the sides of the words on a block, and between two blocks. */
const AIR = 6;
const BETWEEN = 5;

/** How wide the words on a block may be, in a podium of this width, at the usual size of text. */
const wordsAcross = (width: number, scale: number): number =>
  ((width - 2 * BETWEEN) / 3 - 2 * AIR) / scale;

/** The room for a name holds the username under it as well. */
const fitsTwo = ({ name }: PodiumMetrics, scale: number): boolean =>
  name / scale >= 2 * HANDLE.line;

/** What all three blocks have in common: how high the words on them are, and how wide. */
type Laid = Readonly<{
  parts: PodiumMetrics;
  width: number;
  /** The username has a line of its own under the name. */
  handles: boolean;
  scale: number;
}>;
type Part = Readonly<{ row: ShownRow; block: number; laid: Laid; climbed: number }>;

/** The heading font's digits stand high in their line: with this above them, in shares of it, they stand in its middle. */
const HIGH_DIGITS = 0.25;

/** The number of the place, cut into the stone under its medal, which says the same to a screen reader. */
const Numeral = ({ rank, high }: Readonly<{ rank: number; high: number }>) => (
  <View aria-hidden style={[s.numeral, { height: high }]}>
    <AppText
      variant="title"
      maxFontSizeMultiplier={1}
      style={{ fontSize: high * 0.88, lineHeight: high * 1.2, paddingTop: high * HIGH_DIGITS }}
    >
      {String(rank)}
    </AppText>
  </View>
);

/** The username under a name; a player without one keeps the line, so that the names stand beside each other. */
function Handle({ row }: Readonly<{ row: ShownRow }>) {
  const second = rowNames(row)?.second ?? null;
  return (
    <AppText variant="label" muted={!row.isMe} numberOfLines={1} style={s.handle}>
      {second === null ? " " : isolatedName(second)}
    </AppText>
  );
}

/** What stands on the block: the place's number, the player's name, and at its foot the score and how far they came up. */
function Words({ row, laid, climbed, edge }: Omit<Part, "block"> & Readonly<{ edge: number }>) {
  const { language } = useI18n();
  const { parts, width, handles, scale } = laid;
  const { place, name, score, foot } = parts;
  const height = name / scale - (handles ? HANDLE.line : 0);
  return (
    <View style={[s.words, { top: MEDAL_OVER - edge, paddingBottom: foot }]}>
      {place === 0 ? null : <Numeral rank={row.rank} high={place} />}
      <View style={s.names}>
        <RowName row={row} room={{ width, height }} largest={NAME} apart style={s.name} />
        {handles ? <Handle row={row} /> : null}
      </View>
      <View style={[s.score, { height: score }]}>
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
        <Words row={row} edge={night ? 0 : EDGE} {...words} />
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
            { bottom: block - MEDAL_OVER, opacity: shown, transform: [{ translateY: drop }] },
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
  const { lines, handles } = podiumNames(top, across);
  const up = top.some((row) => row.isMe) ? climbed : 0;
  // How far the player came up stands where the scores do, also in an event that shows places only.
  const parts = podiumMetrics(height, withScores || up > 0, { scale, lines });
  const { first, beside, blocks } = parts;
  // Without room for two lines the names stand alone.
  const laid = { parts, width: across, handles: handles && fitsTwo(parts, scale), scale };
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
              laid={laid}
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
  sand: { backgroundColor: c.sand, borderTopWidth: EDGE, borderColor: c.edge },
  mine: { backgroundColor: c.gleam, borderColor: c.gold },
  words: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    paddingHorizontal: AIR,
  },
  numeral: { justifyContent: "center", overflow: "visible" },
  // The names and the scores of all three stand on the same lines, over the foot they share.
  names: { flex: 1, alignSelf: "stretch", justifyContent: "flex-end" },
  name: { textAlign: "center" },
  handle: { textAlign: "center", fontSize: HANDLE.size, lineHeight: HANDLE.line },
  score: { flexDirection: "row", alignItems: "center", gap: 5 },
  number: { fontSize: 15, lineHeight: 20, fontVariant: ["tabular-nums"] },
  medal: { position: "absolute", zIndex: 1 },
  lamplight: { position: "absolute", start: "-14%", width: "128%" },
  shadow: { position: "absolute", bottom: -9, start: "-9%", width: "118%", height: 26 },
  whole: { width: "100%", height: "100%" },
});
