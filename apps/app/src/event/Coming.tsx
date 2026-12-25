import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { Box, Way } from "#src/event/hold.ts";
import { boxOf, useHold } from "#src/event/use-hold.ts";
import { Fold } from "#src/motion/Fold.tsx";

/** The space between two parts of Home. */
export const GAP = 16;

/** What is there now, and how it came or went. A change waits until the page lies still under nobody's finger. */
function useTurn(open: boolean) {
  const hold = useHold();
  const place = useRef<View>(null);
  const before = useRef(0);
  const [turn, setTurn] = useState<Readonly<{ open: boolean; way: Way }>>({ open, way: "glides" });
  useEffect(() => {
    if (open === turn.open) return undefined;
    return hold.whenStill(() => {
      const box = boxOf(place.current);
      before.current = box?.height ?? 0;
      setTurn({ open, way: box === null ? "glides" : hold.wayFor(box, open) });
    });
  }, [open, turn.open, hold]);
  const holds = turn.way === "holds";
  const onSpace = () => {
    if (holds) hold.shift((boxOf(place.current)?.height ?? 0) - before.current);
  };
  return { place, there: turn.open, holds, onSpace };
}

/**
 * A part of Home that comes and goes while a person looks. Where they read what stands under it, it opens at once and the
 * page moves with it, so nothing they are about to touch goes away; further down it opens its own space, and what stands
 * below glides. The gap to the next part is inside it, so nothing jumps when it has gone; its sides reach out, so the shade
 * of its cards is not cut off.
 */
export function Coming({
  open,
  gap = GAP,
  children,
}: Readonly<{
  open: boolean;
  /** The space between the parts it stands among. */
  gap?: number;
  children: ReactNode;
}>) {
  const { place, there, holds, onSpace } = useTurn(open);
  return (
    <View ref={place} pointerEvents="box-none" style={[s.out, { marginBottom: -gap }]}>
      <Fold open={there} atOnce={holds} onSpace={onSpace}>
        <View style={[s.in, { paddingBottom: gap }]}>{children}</View>
      </Fold>
    </View>
  );
}

/** Rows that come and go in here do it at once, and move nothing that a person reads under them. */
export function Steady({ children }: Readonly<{ children: ReactNode }>) {
  const hold = useHold();
  const place = useRef<View>(null);
  const last = useRef<Box | null>(null);
  useLayoutEffect(() => {
    const [was, now] = [last.current, boxOf(place.current)];
    last.current = now;
    if (was === null || now === null || was.height === now.height) return;
    const way = hold.wayFor({ top: now.top, height: was.height }, now.height > was.height);
    if (way === "holds") hold.shift(now.height - was.height);
  });
  return <View ref={place}>{children}</View>;
}

/** What a part last had to show: it still stands in it while it closes. */
export function useLast<T>(value: T, there: boolean): T {
  const last = useRef(value);
  if (there) last.current = value;
  return last.current;
}

const SHADE = 12;

const s = StyleSheet.create({
  out: { marginHorizontal: -SHADE },
  in: { paddingHorizontal: SHADE },
});
