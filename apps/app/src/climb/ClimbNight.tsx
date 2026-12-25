import { useState } from "react";
import { Animated, StyleSheet, View, useWindowDimensions } from "react-native";
import { Painted } from "#src/art/Painted.tsx";
import { ARCH, paintingFor, shiftTo, type Painting } from "#src/climb/climb-plan.ts";
import { Directed } from "#src/i18n/Directed.tsx";
import { beat, nativeDriver } from "#src/motion/timing.ts";
import { usePresence } from "#src/motion/use-presence.ts";
import { useGlide } from "#src/onboarding/use-glide.ts";

/** The first line of the painted sky, and the last of its ground: the page goes on in them above and below. */
const SKY = "#020C05";
const GROUND = "#3A2511";
/** The light of the lamps on the gate. */
const LAMP = "#FFBF59";

const middleOf = ({ x, width }: Painting): number => x + width / 2;

/**
 * The picture is laid down once in a window of this width. When its place changes, because other people stand on other
 * stairs, it glides there.
 */
function usePainting(place: Painting | null) {
  const [base, setBase] = useState(place);
  const fits = base !== null && place !== null && middleOf(base) === middleOf(place);
  if (place !== null && !fits) setBase(place);
  const { scale, y } = fits ? shiftTo(base, place) : { scale: 1, y: 0 };
  const moved = [{ translateY: useGlide(y, beat.reveal) }, { scale: useGlide(scale, beat.reveal) }];
  return { base: fits ? base : place, moved };
}

/**
 * The top of the climb by night: the lit gate over the town. Its terrace ends where the stairs begin, `below` over the
 * lower edge of the page (0 until that is known), and `above` is how high the gate may stand. While the ranking runs the
 * arch is open and dark: nobody has arrived. Once it is `final`, light comes into it. The picture is the same in both
 * languages.
 */
export function ClimbNight({
  below,
  above,
  final,
}: Readonly<{ below: number; above: number; final: boolean }>) {
  const { width } = useWindowDimensions();
  const { value } = usePresence(final, { rise: beat.dusk, native: nativeDriver });
  const place = below <= 0 ? null : paintingFor(width, below, above);
  const { base, moved } = usePainting(place);
  return (
    <Directed direction="ltr" pointerEvents="none" aria-hidden style={s.sky}>
      {place === null || base === null ? null : (
        <>
          <View style={[s.ground, { height: Math.max(0, place.bottom + 1) }]} />
          <Animated.View style={[s.picture, liesAt(base), { transform: moved }]}>
            <Painted name="climb-night" style={s.whole} />
            <Animated.View style={[s.arch, { opacity: value }]}>
              {LIGHTS.map(({ art, ...light }) => (
                <Painted key={art} name={art} style={[s.picture, s.warm, archLight(base, light)]} />
              ))}
            </Animated.View>
          </Animated.View>
        </>
      )}
    </Directed>
  );
}

/** The light that comes in through the arch, in widths of it: what fills the arch, and what lies on the ground before it. */
const LIGHTS = [
  { art: "light-road", wide: 2, high: 2.5, middle: 0.615 },
  { art: "light-lantern", wide: 5, high: 2.4, middle: 0.668 },
] as const;

const liesAt = ({ x, ...lies }: Painting) => ({ ...lies, left: x });

/** Where such a light lies in the picture. */
function archLight(
  { width, height }: Painting,
  { wide, high, middle }: Omit<(typeof LIGHTS)[number], "art">,
) {
  const arch = height * ARCH;
  return {
    width: arch * wide,
    height: arch * high,
    left: (width - arch * wide) / 2,
    bottom: height * (1 - middle) - (arch * high) / 2,
  };
}

const s = StyleSheet.create({
  sky: { ...StyleSheet.absoluteFill, backgroundColor: SKY, overflow: "hidden" },
  ground: { position: "absolute", bottom: 0, left: 0, right: 0, backgroundColor: GROUND },
  picture: { position: "absolute" },
  whole: { width: "100%", height: "100%" },
  arch: { ...StyleSheet.absoluteFill },
  warm: { tintColor: LAMP },
});
