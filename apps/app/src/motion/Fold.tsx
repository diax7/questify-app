import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Animated, StyleSheet, View } from "react-native";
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
  const { drawn, value } = usePresence(open);
  // What is open from the start takes its space at once; what opens later is measured first.
  const [height, setHeight] = useState<number | undefined>(open ? undefined : 0);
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
          height:
            height === undefined || free
              ? undefined
              : value.interpolate({ inputRange: [0, 1], outputRange: [0, height] }),
        },
      ]}
    >
      <View onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}>{children}</View>
    </Animated.View>
  );
}

const s = StyleSheet.create({ box: { overflow: "hidden" } });
