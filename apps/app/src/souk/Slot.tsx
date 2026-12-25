import { EXPEDITION as c } from "@questify/shared";
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Animated, StyleSheet, type LayoutChangeEvent } from "react-native";
import { useBring } from "#src/components/PageBody.tsx";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

type Sides = Readonly<{ offer: ReactNode; ticket: ReactNode }>;
type Heights = { offer?: number; ticket?: number };

const native = { useNativeDriver: nativeDriver, isInteraction: false };
/** The height of a part changes with it, which only JavaScript can do. */
const script = { useNativeDriver: false, isInteraction: false };

/** Which of the two is there, and how one gives way to the other. */
function usePassage(out: boolean, glides: boolean) {
  const moves = useReduceMotion() === false;
  const bring = useBring();
  const [was, setWas] = useState(out);
  const [moving, setMoving] = useState(false);
  const heights = useRef<Heights>({});
  const [ready, setReady] = useState(false);
  /** The prize: 0 there, 1 gone. */
  const [away] = useState(() => new Animated.Value(out ? 1 : 0));
  /** The ticket: 0 behind the slot, 1 out. */
  const [way] = useState(() => new Animated.Value(out ? 1 : 0));
  const [room] = useState(() => new Animated.Value(0));
  if (was !== out) {
    setWas(out);
    setMoving(moves && glides);
    setReady(false);
  }
  useEffect(() => {
    if (!moving) {
      away.setValue(out ? 1 : 0);
      way.setValue(out ? 1 : 0);
      return undefined;
    }
    if (!ready) return undefined;
    const { offer = 0, ticket = 0 } = heights.current;
    bring(null);
    const first = { ...native, duration: beat.arrive };
    const run = out
      ? Animated.sequence([
          Animated.timing(away, { ...first, toValue: 1, easing: ease.in }),
          Animated.parallel([
            Animated.timing(way, {
              ...native,
              toValue: 1,
              duration: beat.reveal,
              easing: ease.out,
            }),
            Animated.timing(room, {
              ...script,
              toValue: ticket,
              duration: beat.reveal,
              easing: ease.out,
            }),
          ]),
        ])
      : Animated.sequence([
          Animated.timing(way, { ...first, toValue: 0, easing: ease.in }),
          Animated.parallel([
            Animated.timing(away, { ...first, toValue: 0, easing: ease.out }),
            Animated.timing(room, {
              ...script,
              toValue: offer,
              duration: beat.arrive,
              easing: ease.out,
            }),
          ]),
        ]);
    run.start(({ finished }) => {
      if (finished) setMoving(false);
    });
    return () => run.stop();
  }, [moving, ready, out, away, way, room, bring]);
  /** What is there gives the room its height. What comes is measured before it is seen; then the change can start. */
  const measure = (side: keyof Heights) => (event: LayoutChangeEvent) => {
    const { height } = event.nativeEvent.layout;
    heights.current[side] = height;
    if (side !== (out ? "ticket" : "offer")) return;
    if (moving) setReady(true);
    else room.setValue(height);
  };
  return { moving, away, way, room, measure, height: heights.current.ticket ?? 900 };
}

/** One of the two. While they change places both lie at the top of the room, and only the one that stays can be touched. */
function Side({
  stays,
  moving,
  onLayout,
  style,
  children,
}: Readonly<{
  stays: boolean;
  moving: boolean;
  onLayout: (event: LayoutChangeEvent) => void;
  style: ComponentProps<typeof Animated.View>["style"];
  children: ReactNode;
}>) {
  return (
    <Animated.View
      onLayout={onLayout}
      pointerEvents={stays ? "auto" : "none"}
      style={[moving && s.over, style]}
    >
      {children}
    </Animated.View>
  );
}

/**
 * A prize and the ticket that is made of it, in one place (section 3.5). The prize fades, and the ticket comes out of a slot
 * in the counter; given back, it goes in again and the prize returns. One of the two is given, and the other one stays as it
 * was until it has gone. `glides` says that the one becomes the other; what is simply opened is there at once.
 */
export function Slot({ offer, ticket, glides }: Sides & Readonly<{ glides: boolean }>) {
  const out = ticket !== null;
  const last = useRef<Sides>({ offer, ticket });
  last.current = { offer: offer ?? last.current.offer, ticket: ticket ?? last.current.ticket };
  const { moving, away, way, room, measure, height } = usePassage(out, glides);
  const fades = away.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const rises = way.interpolate({ inputRange: [0, 1], outputRange: [-height, 0] });
  return (
    <Animated.View style={[s.sides, moving && [s.clip, { height: room }]]}>
      {moving || !out ? (
        <Side stays={!out} moving={moving} onLayout={measure("offer")} style={{ opacity: fades }}>
          {last.current.offer}
        </Side>
      ) : null}
      {moving || out ? (
        <Side stays={out} moving={moving} onLayout={measure("ticket")} style={s.under}>
          <Animated.View style={{ transform: [{ translateY: rises }] }}>
            {last.current.ticket}
          </Animated.View>
          <Animated.View style={[s.slot, { opacity: away }]} />
        </Side>
      ) : null}
    </Animated.View>
  );
}

const SIDE = 18;
const s = StyleSheet.create({
  // Wider than what it holds, so the shadow at the sides is not cut off while it moves.
  sides: { marginHorizontal: -SIDE, paddingHorizontal: SIDE },
  clip: { overflow: "hidden" },
  over: { position: "absolute", top: 0, start: SIDE, end: SIDE },
  under: { paddingTop: 4, paddingBottom: 14 },
  slot: {
    position: "absolute",
    top: 0,
    start: 0,
    end: 0,
    height: 8,
    borderRadius: 4,
    backgroundColor: c.walnut,
    boxShadow: "inset 0 2px 3px #1B0E0499, 0 1px 0 #FFFFFFB3",
  },
});
