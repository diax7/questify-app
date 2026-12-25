import { EXPEDITION as c } from "@questify/shared";
import { useEffect, useState, type ReactNode } from "react";
import { Animated, View, type DimensionValue } from "react-native";
import { useSwing } from "#src/motion/Breathe.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { useReduceMotion } from "#src/motion/settings.ts";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

/** One block of a page that is still coming: paper with a slow light on it. */
export function Bone({
  width = "100%",
  height,
  radius = 14,
}: Readonly<{ width?: DimensionValue; height: DimensionValue; radius?: number }>) {
  const swing = useSwing(true);
  return (
    <Animated.View
      style={{
        width,
        height,
        borderRadius: radius,
        backgroundColor: c.sand,
        opacity: swing.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0.95] }),
      }}
    />
  );
}

/**
 * The box around bones: a screen reader hears that the page is loading, and the bones come in only when the answer takes
 * a moment, so a quick one is never announced by a flash of grey.
 */
export function Loading({ children }: Readonly<{ children: ReactNode }>) {
  const { t } = useI18n();
  const moves = useReduceMotion() === false;
  const [shown] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const run = Animated.timing(shown, {
      toValue: 1,
      delay: beat.wait,
      duration: moves ? beat.arrive : 0,
      easing: ease.out,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    });
    run.start();
    return () => run.stop();
  }, [moves, shown]);
  return (
    <Animated.View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t("common.loading")}
      style={{ gap: 12, opacity: shown }}
    >
      {children}
    </Animated.View>
  );
}

/** The outline of a list while it loads: a picture, two lines and a value, as the real rows will stand. */
export function ListSkeleton({ rows = 4, tall = 84 }: Readonly<{ rows?: number; tall?: number }>) {
  return (
    <Loading>
      {Array.from({ length: rows }, (_, row) => (
        <View
          key={row}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 14,
            minHeight: tall,
            paddingHorizontal: 14,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: c.rule,
            backgroundColor: c.ivory,
          }}
        >
          <Bone width={48} height={48} radius={24} />
          <View style={{ flex: 1, gap: 10 }}>
            <Bone width="62%" height={14} radius={7} />
            <Bone width="38%" height={12} radius={6} />
          </View>
          <Bone width={44} height={18} radius={9} />
        </View>
      ))}
    </Loading>
  );
}
