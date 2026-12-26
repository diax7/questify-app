import type { Equipment, Language } from "@questify/shared";
import type { ReactNode } from "react";
import { Animated, Image, StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { figureArt, frameArt } from "#src/art/meaning.ts";
import { ART } from "#src/art/registry.ts";
import { Avatar } from "#src/components/Avatar.tsx";
import { faceOf } from "#src/components/avatar-look.ts";
import { OnTone } from "#src/components/Tone.tsx";
import { Directed } from "#src/i18n/Directed.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { useSwing } from "#src/motion/Breathe.tsx";
import { Swap } from "#src/motion/Swap.tsx";
import { turningPoint } from "#src/motion/turning-point.ts";
import { LevelBadge } from "#src/questify/LevelBadge.tsx";
import { NamePlate } from "#src/questify/NamePlate.tsx";
import { figurePlace, mirrored, type Place, type StageRoom } from "#src/screens/stage-room.ts";

/** The dark over the arch and the floor before the plinth, where the painting ends: a page goes on in these colours. */
export const CEILING = "#080301";
export const GROUND = "#2A1B0E";

/** Who stands on the stage, and what this player wears. */
export type Look = Readonly<{
  /** The character the player started with. One that was earned, in `equipment`, stands in its place. */
  name: string;
  username: string;
  equipment?: Equipment | undefined;
}>;

/** Where something stands on the stage. Only inside of it, for the stage never turns. */
export const at = ({ x, y, width, height }: Place) =>
  ({ position: "absolute", left: x, top: y, width, height }) as const;

/** The light of the two lanterns: they flicker, each in its own time. */
function Lamps({ room, lively }: Readonly<{ room: StageRoom; lively: boolean }>) {
  const swing = useSwing(lively);
  return room.lamps.map((lamp, index) => (
    <Animated.Image
      key={lamp.x}
      source={ART["light-lantern"]}
      accessible={false}
      importantForAccessibility="no"
      fadeDuration={0}
      style={[
        at(lamp),
        {
          opacity: swing.interpolate({
            inputRange: [0, 1],
            outputRange: index === 0 ? [0.5, 0.36] : [0.36, 0.5],
          }),
        },
      ]}
    />
  ));
}

const feet = ({ x, y, width, height }: Place) => turningPoint(x + width / 2, y + height);

/** The plinth while nobody stands on it. */
const NOBODY = "";

/**
 * The character with its shadow on the plinth. It breathes from its feet, so it never leaves the ground, and whoever comes
 * to stand there grows out of the same point.
 */
function Figure({
  room,
  look,
  lively,
}: Readonly<{ room: StageRoom; look: Look | null; lively: boolean }>) {
  const swing = useSwing(lively && look !== null);
  const value = look === null ? NOBODY : faceOf(look.name, look.equipment);
  const origin = { transformOrigin: feet(figurePlace(room, null).figure) };
  const breath = {
    transform: [
      { scaleY: swing.interpolate({ inputRange: [0, 1], outputRange: [1, 1.014] }) },
      { scaleX: swing.interpolate({ inputRange: [0, 1], outputRange: [1, 1.004] }) },
    ],
  };
  return (
    <Swap value={value} style={[StyleSheet.absoluteFill, origin]}>
      {(drawn) => {
        if (drawn === NOBODY) return null;
        const art = drawn === null ? null : figureArt(drawn);
        const { figure, shadow } = figurePlace(room, art);
        return (
          <>
            <Image
              source={ART["light-out"]}
              accessible={false}
              importantForAccessibility="no"
              fadeDuration={0}
              resizeMode="stretch"
              style={at(shadow)}
            />
            <Animated.View style={[StyleSheet.absoluteFill, origin, breath]}>
              {art === null ? (
                <View style={at(figure)}>
                  <Avatar
                    name={look?.name ?? ""}
                    username={look?.username ?? ""}
                    size={figure.width}
                  />
                </View>
              ) : (
                <Art
                  name={art}
                  size={figure.width}
                  aspect={figure.width / figure.height}
                  style={at(figure)}
                />
              )}
            </Animated.View>
          </>
        );
      }}
    </Swap>
  );
}

/** The title a player wears, on a plate at the edge of the plinth. */
const Plate = ({ place, title }: Readonly<{ place: Place; title: string | null }>) => (
  <Swap value={title} from={0.86} style={[at(place), s.middle]}>
    {(name) => (name === null ? null : <NamePlate name={name} height={place.height} />)}
  </Swap>
);

/** The ring behind them and the name on the plate; nothing where they wear neither. */
const wornBy = (look: Look | null, language: Language) => ({
  frame: frameArt(look?.equipment?.frame?.visualKey),
  title: look?.equipment?.title?.name[language] ?? null,
});

/**
 * The stage a player's character stands on (ADR-844): their own frame behind them like a ring, their level's crest beside
 * them, their title on the plinth. When something they wear changes, only that part is exchanged. It is decorative: the
 * words around it, or the choice that is selected, say the same to a screen reader.
 */
export function CharacterStage({
  room,
  look,
  level,
  lively = true,
  light,
  over,
}: Readonly<{
  room: StageRoom;
  /** Null while nobody stands there. */
  look: Look | null;
  /** Left out where the page says the level itself. */
  level?: number | undefined;
  /** One thing breathes on a screen; where something else does, the character stands still. */
  lively?: boolean;
  /** A light that plays on the curtain, behind whoever stands there. */
  light?: ReactNode;
  /** What plays in front of them. */
  over?: ReactNode;
}>) {
  const { language, rtl } = useI18n();
  const { ring } = room;
  // Beside the character where a line ends, in either language; the painting itself never turns.
  const crest = rtl ? mirrored(room, room.crest) : room.crest;
  const worn = wornBy(look, language);
  return (
    <Directed
      direction="ltr"
      aria-hidden
      pointerEvents="none"
      style={[s.stage, { width: room.width, height: room.height }]}
    >
      <Image
        source={ART["stage-night"]}
        accessible={false}
        importantForAccessibility="no"
        fadeDuration={0}
        style={at(room.painting)}
      />
      <Lamps room={room} lively={lively} />
      {light}
      <Swap value={worn.frame} style={at(ring)}>
        {(frame) => (frame === null ? null : <Art name={frame} size={ring.width} />)}
      </Swap>
      <Figure room={room} look={look} lively={lively} />
      <Plate place={room.plate} title={worn.title} />
      {level === undefined ? null : (
        <View style={at(crest)}>
          <LevelBadge level={level} size={crest.width} />
        </View>
      )}
      {over}
    </Directed>
  );
}

/**
 * The stage as a picture on a page or in a sheet, with round corners. `children` are the words on the floor before it,
 * which grows with them.
 */
export function StageCard({
  children,
  ...stage
}: Parameters<typeof CharacterStage>[0] & Readonly<{ children?: ReactNode }>) {
  const { width, height, floor } = stage.room;
  return (
    <View style={[s.card, { width, minHeight: height }]}>
      <CharacterStage {...stage} />
      {children === undefined ? null : (
        <OnTone tone="night">
          <View style={[s.words, { marginTop: floor - height }]}>{children}</View>
        </OnTone>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  stage: { overflow: "hidden", backgroundColor: CEILING },
  card: { alignSelf: "center", borderRadius: 24, overflow: "hidden", backgroundColor: GROUND },
  words: { alignItems: "center", gap: 2, paddingHorizontal: 14, paddingBottom: 14 },
  middle: { alignItems: "center", justifyContent: "center" },
});
