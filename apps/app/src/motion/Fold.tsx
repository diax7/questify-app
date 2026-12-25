import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Animated, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { useReduceMotion } from "#src/motion/settings.ts";
import { usePresence } from "#src/motion/use-presence.ts";

/** Whether it stands wide open: it opened without motion, or has finished to. */
function useStandsOpen(open: boolean, value: Animated.Value): boolean {
  const moves = useReduceMotion() === false;
  const [arrived, setArrived] = useState(open);
  if (!open && arrived) setArrived(false);
  useEffect(() => {
    if (!open) return undefined;
    const told = value.addListener(({ value: at }) => {
      if (at >= 1) setArrived(true);
    });
    return () => value.removeListener(told);
  }, [open, value]);
  return open && (arrived || !moves);
}

/** What opens is drawn without any space first, and begins once its height is known: else it would jump open at the end. */
function useUnfolding(open: boolean, atOnce: boolean) {
  const [height, setHeight] = useState<number>();
  const { drawn, value } = usePresence(open, { ready: atOnce || height !== undefined });
  if (!drawn && height !== undefined) setHeight(undefined);
  const measure = ({ nativeEvent }: LayoutChangeEvent) => setHeight(nativeEvent.layout.height);
  return { drawn, value, height: height ?? 0, measure };
}

/**
 * A part that comes and goes inside a page: it opens its own space while it fades in and closes the same way, so what
 * stands below glides instead of jumping. Without motion it is simply there, or not. Its content stays drawn until it has
 * closed: keep giving it what it last showed. With `atOnce` it only fades and its space is there, or gone, in one moment;
 * `onSpace` is told of that moment before it is drawn. Once it stands open it is as high as its content: what grows or goes
 * inside it moves what stands below in the same moment, not a moment later.
 */
export function Fold({
  open,
  atOnce = false,
  onSpace,
  children,
}: Readonly<{
  open: boolean;
  atOnce?: boolean;
  onSpace?: (() => void) | undefined;
  children: ReactNode;
}>) {
  const { drawn, value, height, measure } = useUnfolding(open, atOnce);
  const free = useStandsOpen(open, value) || atOnce;
  const told = useRef(onSpace);
  told.current = onSpace;
  useLayoutEffect(() => told.current?.(), [drawn]);
  if (!drawn) return null;
  return (
    <Animated.View
      style={[
        s.box,
        {
          opacity: value,
          height: free
            ? undefined
            : value.interpolate({ inputRange: [0, 1], outputRange: [0, height] }),
        },
      ]}
    >
      <View onLayout={measure}>{children}</View>
    </Animated.View>
  );
}

const s = StyleSheet.create({ box: { overflow: "hidden" } });
