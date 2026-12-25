import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import { Animated, Platform, type FlatList, type NativeScrollEvent } from "react-native";
import { ease } from "#src/motion/timing.ts";
import type { TrailItem } from "#src/trail/trail-items.ts";
import { awayOf, type Away, type Spot } from "#src/trail/trail-view.ts";

export type Road = Readonly<{
  list: RefObject<FlatList<TrailItem> | null>;
  /** How far the road has been scrolled. */
  at: RefObject<number>;
  /** The player has moved it since they came back to it: from then on it moves only for them. */
  touched: RefObject<boolean>;
  /** Where the next stop is when it is not on the screen, unless the road goes there now. */
  away: Away;
  /** The piece of the ground at the top of the screen. */
  near: number;
  /** In a browser: the list has gone to where it starts. */
  begun: boolean;
  jump: (y: number) => void;
  /** Moves by as much as something around it has grown or shrunk. A glide that is under way goes on from there. */
  shift: (by: number) => void;
  /** Goes there in its own time, unless the player takes over. */
  glide: (y: number, time: Readonly<{ duration: number; delay?: number }>) => void;
  /** For the list. */
  watches: Readonly<Record<string, unknown>>;
}>;

/** How the road moves under the player's finger, and by itself. */
export function useRoad({
  view,
  piece,
  next,
  opens,
}: Readonly<{
  /** The height of the screen's part that shows it. */
  view: number;
  piece: number;
  next: Spot | null;
  /** Where the list starts. */
  opens: number;
}>): Road {
  const list = useRef<FlatList<TrailItem>>(null);
  const at = useRef(opens);
  const touched = useRef(false);
  const run = useRef<Animated.CompositeAnimation | null>(null);
  /** How far everything has been shifted since the last glide began. */
  const drift = useRef(0);
  const [spot, setSpot] = useState(() => ({ near: Math.floor(opens / piece), away: null as Away }));
  const [begun, setBegun] = useState(false);

  const look = useCallback(() => {
    const near = Math.floor(Math.max(0, at.current) / piece);
    const away = run.current === null ? awayOf(next, at.current, view) : null;
    setSpot((now) => (now.near === near && now.away === away ? now : { near, away }));
  }, [next, piece, view]);
  const latest = useRef(look);
  latest.current = look;
  useEffect(look, [look]);
  const halt = useCallback(() => {
    run.current?.stop();
    run.current = null;
  }, []);
  useEffect(() => halt, [halt]);

  const go = useCallback((y: number) => {
    list.current?.scrollToOffset({ offset: Math.max(0, y), animated: false });
  }, []);
  // The list says only later that it has moved, and what follows at once has to know where the road stands.
  const jump = useCallback(
    (y: number) => {
      halt();
      at.current = Math.max(0, y);
      go(at.current);
    },
    [halt, go],
  );
  const shift = useCallback(
    (by: number) => {
      at.current += by;
      drift.current += by;
      go(at.current);
    },
    [go],
  );
  // A list goes to its first row by itself, but only some pictures later. The road stands at its place in the first one,
  // and keeps that place when the list has gone.
  useLayoutEffect(() => jump(at.current), [jump]);
  const settled = useRef(false);
  const settle = useCallback(() => {
    if (settled.current) return;
    settled.current = true;
    go(at.current);
  }, [go]);
  const glide = useCallback(
    (y: number, time: Readonly<{ duration: number; delay?: number }>) => {
      run.current?.stop();
      drift.current = 0;
      const place = new Animated.Value(at.current);
      place.addListener(({ value }) => go(value + drift.current));
      run.current = Animated.timing(place, {
        ...time,
        toValue: Math.max(0, y),
        easing: ease.inOut,
        // Only the page's own code can move a list step by step.
        useNativeDriver: false,
        isInteraction: false,
      });
      latest.current();
      run.current.start(({ finished }) => {
        place.removeAllListeners();
        if (!finished) return;
        run.current = null;
        latest.current();
      });
    },
    [go],
  );

  const watches = useMemo(() => {
    const takeOver = () => {
      touched.current = true;
      halt();
    };
    return {
      onScroll: ({ nativeEvent }: Readonly<{ nativeEvent: NativeScrollEvent }>) => {
        at.current = nativeEvent.contentOffset.y;
        if (Platform.OS === "web" && at.current > 0) setBegun(true);
        look();
      },
      scrollEventThrottle: 32,
      onContentSizeChange: settle,
      onScrollBeginDrag: takeOver,
      // A browser tells of a wheel and of a finger, but not that a drag begins.
      ...(Platform.OS === "web" ? { onWheel: takeOver, onTouchMove: takeOver } : {}),
    };
  }, [look, halt, settle]);
  return { list, at, touched, ...spot, begun, jump, shift, glide, watches };
}
