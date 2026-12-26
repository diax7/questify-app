import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  useWindowDimensions,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
} from "react-native";
import { useReduceMotion } from "#src/motion/settings.ts";
import { awayFrom, cliffRoom, opensAt, type CliffRoom } from "#src/questify/cliff.ts";

/** The widest the painting gets: in a larger window the cliff stands in its middle. */
const WIDEST_CLIFF = 480;

/** Where the page stands on the road, and the way back to the player's own post. */
function usePlace(room: CliffRoom, level: number) {
  const page = useRef<ScrollView>(null);
  const [view, setView] = useState(0);
  const [away, setAway] = useState<"up" | "down" | null>(null);
  const moves = useReduceMotion() === false;
  const own = opensAt(room, level, view);
  const first = useRef(own);
  first.current = own;
  // A browser knows no first place of a page: each one is taken there before it is drawn, the outline and then the road.
  const scroll = useCallback((next: ScrollView | null) => {
    page.current = next;
    next?.scrollTo({ y: first.current, animated: false });
  }, []);
  useLayoutEffect(() => {
    if (view > 0) page.current?.scrollTo({ y: first.current, animated: false });
  }, [room, view]);
  const back = useCallback(
    () => page.current?.scrollTo({ y: first.current, animated: moves }),
    [moves],
  );
  // The page goes along when the next lamp catches light.
  const before = useRef(level);
  useEffect(() => {
    if (before.current !== level) back();
    before.current = level;
  }, [level, back]);
  return {
    scroll,
    view,
    own,
    away,
    onLayout: ({ nativeEvent }: LayoutChangeEvent) =>
      setView(Math.round(nativeEvent.layout.height)),
    onScroll: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) =>
      setAway(awayFrom(room, level, { top: nativeEvent.contentOffset.y, view })),
    back,
  };
}

/** The cliff in this window with this many posts, and where the page stands on it. */
export function useRoadPlace(posts: number, level: number) {
  const width = Math.min(useWindowDimensions().width, WIDEST_CLIFF);
  const room = useMemo(() => cliffRoom(width, posts), [width, posts]);
  return { room, ...usePlace(room, level) };
}
