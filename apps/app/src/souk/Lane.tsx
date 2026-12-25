import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { FlatList, Image, StyleSheet, View, type NativeScrollEvent } from "react-native";
import type { Pull } from "#src/api/use-fresh.ts";
import { ART } from "#src/art/registry.ts";
import { pullControl } from "#src/components/pull-control.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { useReduceMotion } from "#src/motion/settings.ts";
import { Strip } from "#src/souk/Strip.tsx";
import { Ground, pieceOf } from "#src/trail/Ground.tsx";

export type Size = Readonly<{ width: number; height: number }>;
type Row = Readonly<{ key: string }>;
type Missed = Readonly<{ index: number; highestMeasuredFrameIndex: number }>;

/** The painted lane is twice as wide as high; a phone sees its middle, and no screen more of it than its own width. */
const sceneOf = (width: number): Size => {
  const height = Math.max(width / 2, Math.min(420, Math.round(width * 0.923)));
  return { width: height * 2, height };
};

/** Where in the picture the stalls and the gate end. From here on there is only calm sand, for the cards to stand on. */
const SAND = 0.45;

/** The cloth over the lane is a little less deep on a short screen. */
const clothOf = ({ height }: Size): number => (height < 460 ? 32 : 40);

/** Where the list stands, and how high it is, so only the pieces of the wall that can be seen are there. */
export function useWall(width: number) {
  const piece = pieceOf(width);
  const [near, setNear] = useState(0);
  const [height, setHeight] = useState(0);
  const watches = useMemo(
    () => ({
      onScroll: ({ nativeEvent }: Readonly<{ nativeEvent: NativeScrollEvent }>) =>
        setNear(Math.floor(Math.max(0, nativeEvent.contentOffset.y) / piece)),
      scrollEventThrottle: 32,
      onContentSizeChange: (_width: number, high: number) => setHeight(high),
    }),
    [piece],
  );
  return { near, height, watches };
}

/** The list draws the rows ahead of the player in steps of about this long. */
const DRAWN_MS = 80;

/**
 * Where the lane goes by itself: back to its top, where a new pass or an answer stands, and to the row `at` as long as there
 * is one. Below 0 that is no row but the head of the lane.
 */
export function useLaneWay<T extends Row>(at?: number) {
  const list = useRef<FlatList<T>>(null);
  const next = useRef<ReturnType<typeof setTimeout>>(undefined);
  const animated = useReduceMotion() === false;
  const toTop = useCallback(
    () => list.current?.scrollToOffset({ offset: 0, animated }),
    [animated],
  );
  const toRow = useCallback(
    (index: number) => list.current?.scrollToIndex({ index, viewPosition: 0.5, animated: false }),
    [],
  );
  /** Nobody knows yet where a row further down stands: the lane goes as far as it is drawn, and on from there. */
  const onMissed = useCallback(
    ({ index, highestMeasuredFrameIndex: last }: Missed) => {
      toRow(last);
      next.current = setTimeout(() => toRow(index), DRAWN_MS);
    },
    [toRow],
  );
  useEffect(() => {
    if (at === undefined) return undefined;
    if (at < 0) toTop();
    else toRow(at);
    return () => clearTimeout(next.current);
  }, [at, toTop, toRow]);
  return { list, toTop, onMissed };
}

/**
 * The market lane in the evening, seen from under the cloth of a stall: what waits for the player on the sand, and under
 * it the shelves, one board after the other. The goods slide up behind the cloth.
 */
export function Lane<T extends Row>({
  size,
  rows,
  way,
  pull,
  renderRow,
  head,
  foot,
}: Readonly<{
  size: Size;
  rows: readonly T[];
  way: Pick<ReturnType<typeof useLaneWay<T>>, "list" | "onMissed">;
  pull: Pull | undefined;
  renderRow: (row: T) => ReactElement;
  /** What waits for the player. */
  head: ReactNode;
  foot: ReactElement;
}>) {
  const { width } = size;
  const { near, height, watches } = useWall(width);
  const scene = sceneOf(width);
  const cloth = clothOf(size);
  return (
    <View style={s.lane}>
      <FlatList
        ref={way.list}
        onScrollToIndexFailed={way.onMissed}
        data={rows}
        renderItem={({ item }) => renderRow(item)}
        keyExtractor={keyOf}
        initialNumToRender={4}
        windowSize={7}
        // The light of a price reaches over the edge of its board.
        removeClippedSubviews={false}
        ListHeaderComponent={
          <View style={{ paddingTop: scene.height * SAND }}>
            <View pointerEvents="none" style={[s.under, { width, height: scene.height }]}>
              <Ground
                width={width}
                height={Math.max(size.height, height)}
                near={near}
                art="souk-wall"
              />
              <View style={[s.view, { width, height: scene.height }]}>
                <Image
                  accessible={false}
                  importantForAccessibility="no"
                  source={ART["souk-lane"]}
                  style={[scene, { marginStart: (width - scene.width) / 2 }]}
                />
              </View>
            </View>
            {head}
          </View>
        }
        ListFooterComponent={foot}
        {...watches}
        {...pullControl(pull, cloth)}
      />
      <Enter rise={-cloth} style={s.cloth}>
        <Strip art="souk-awning" width={width} height={cloth} />
      </Enter>
    </View>
  );
}

const keyOf = ({ key }: Row): string => key;

const s = StyleSheet.create({
  lane: { flex: 1 },
  under: { position: "absolute", top: 0, start: 0 },
  view: { overflow: "hidden" },
  cloth: { position: "absolute", top: 0, start: 0, end: 0, pointerEvents: "none" },
});
