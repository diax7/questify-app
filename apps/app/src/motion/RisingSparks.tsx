import { useEffect, useState } from "react";
import { Animated, StyleSheet } from "react-native";
import { Directed } from "#src/i18n/Directed.tsx";
import { scatter } from "#src/motion/plan.ts";
import { ease, nativeDriver } from "#src/motion/timing.ts";

const SPARKS = 7;

/** A few sparks that rise over a painted place at night. `night` is how dark it is, from 0 to 1. Mount it only where things move. */
export function RisingSparks({
  width,
  height,
  night,
}: Readonly<{ width: number; height: number; night: Animated.Value }>) {
  const [sparks] = useState(() => Array.from({ length: SPARKS }, () => new Animated.Value(0)));
  useEffect(() => {
    const loops = sparks.map((spark, index) =>
      Animated.loop(
        Animated.timing(spark, {
          toValue: 1,
          duration: 5200 + scatter(index, 1) * 4200,
          delay: scatter(index, 2) * 2600,
          easing: ease.even,
          useNativeDriver: nativeDriver,
          isInteraction: false,
        }),
      ),
    );
    loops.forEach((loop) => loop.start());
    return () => loops.forEach((loop) => loop.stop());
  }, [sparks]);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: night }]}>
      <Directed direction="ltr">
        {sparks.map((spark, index) => (
          <Animated.View
            key={index}
            style={[
              s.spark,
              {
                left: width * (0.16 + scatter(index, 3) * 0.7),
                top: height * (0.34 + scatter(index, 4) * 0.5),
                opacity: spark.interpolate({
                  inputRange: [0, 0.2, 0.7, 1],
                  outputRange: [0, 0.9, 0.7, 0],
                }),
                transform: [
                  { translateY: spark.interpolate({ inputRange: [0, 1], outputRange: [0, -90] }) },
                  {
                    translateX: spark.interpolate({
                      inputRange: [0, 0.5, 1],
                      outputRange: [0, scatter(index, 5) * 30 - 15, 0],
                    }),
                  },
                ],
              },
            ]}
          />
        ))}
      </Directed>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  spark: {
    position: "absolute",
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#FFD98A",
    boxShadow: "0 0 7px 2px #FFB54A",
  },
});
