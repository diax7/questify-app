import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Animated, StyleSheet, type View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import type { ArtName } from "#src/art/registry.ts";
import { Directed } from "#src/i18n/Directed.tsx";
import { coinsFor, throwPath, type Point } from "#src/motion/plan.ts";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

type Trip = Readonly<{
  id: number;
  from: Point;
  to: Point;
  count: number;
  landed: (() => void) | undefined;
}>;

const COIN = 26;

function centreIn(field: View, node: View): Promise<Point> {
  return new Promise((resolve, reject) => {
    node.measureLayout(
      field,
      (x, y, width, height) => resolve({ x: x + width / 2, y: y + height / 2 }),
      () => reject(new Error("not laid out")),
    );
  });
}

/**
 * Points that fly from where they were won to where they are kept. Put `field` on a box that holds both places, `from`
 * and `to` on the two places and `layer` last inside the box. `launch` always calls `landed`, with or without motion,
 * so the number a person reads never depends on an animation.
 */
export function useFlight(art: ArtName): Readonly<{
  field: RefObject<View | null>;
  from: RefObject<View | null>;
  to: RefObject<View | null>;
  layer: ReactNode;
  launch: (points: number, landed?: () => void) => void;
}> {
  const field = useRef<View>(null);
  const from = useRef<View>(null);
  const to = useRef<View>(null);
  const trips = useRef(0);
  const [trip, setTrip] = useState<Trip | null>(null);
  const moves = useReduceMotion() === false;
  const launch = useCallback(
    (points: number, landed?: () => void) => {
      const count = coinsFor(points);
      const [box, start, end] = [field.current, from.current, to.current];
      if (!moves || count === 0 || box === null || start === null || end === null) {
        landed?.();
        return;
      }
      void Promise.all([centreIn(box, start), centreIn(box, end)]).then(
        ([a, b]) => {
          trips.current += 1;
          setTrip({ id: trips.current, from: a, to: b, count, landed });
        },
        () => landed?.(),
      );
    },
    [moves],
  );
  // Coins that are taken away in the air have landed: `Coins` says so as it leaves.
  const layer =
    trip === null || !moves ? null : (
      <Coins key={trip.id} trip={trip} art={art} done={() => setTrip(null)} />
    );
  return { field, from, to, layer, launch };
}

function Coins({ trip, art, done }: Readonly<{ trip: Trip; art: ArtName; done: () => void }>) {
  const [coins] = useState(() => Array.from({ length: trip.count }, () => new Animated.Value(0)));
  const finish = useRef(done);
  finish.current = done;
  useEffect(() => {
    let told = false;
    const land = () => {
      if (!told) {
        told = true;
        trip.landed?.();
      }
    };
    const run = Animated.stagger(
      beat.stagger,
      coins.map((coin) =>
        Animated.timing(coin, {
          toValue: 1,
          duration: beat.fly,
          easing: ease.inOut,
          useNativeDriver: nativeDriver,
          isInteraction: false,
        }),
      ),
    );
    const first = setTimeout(land, beat.fly);
    run.start(() => {
      land();
      finish.current();
    });
    return () => {
      clearTimeout(first);
      land();
      run.stop();
    };
  }, [coins, trip]);
  // The path is measured from the real left edge, so the layer never mirrors.
  return (
    <Directed
      direction="ltr"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      {coins.map((coin, index) => {
        const bend = trip.count === 1 ? 0 : (index / (trip.count - 1)) * 2 - 1;
        const path = throwPath(trip.from, trip.to, bend);
        return (
          <Animated.View
            key={index}
            style={{
              position: "absolute",
              left: -COIN / 2,
              top: -COIN / 2,
              opacity: coin.interpolate({
                inputRange: [0, 0.08, 0.9, 1],
                outputRange: [0, 1, 1, 0],
              }),
              transform: [
                {
                  translateX: coin.interpolate({
                    inputRange: path.inputRange,
                    outputRange: path.x,
                  }),
                },
                {
                  translateY: coin.interpolate({
                    inputRange: path.inputRange,
                    outputRange: path.y,
                  }),
                },
                {
                  scale: coin.interpolate({
                    inputRange: [0, 0.4, 1],
                    outputRange: [0.5, 1.1, 0.6],
                  }),
                },
              ],
            }}
          >
            <Art name={art} size={COIN} />
          </Animated.View>
        );
      })}
    </Directed>
  );
}
