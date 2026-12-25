import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import type { Pull } from "#src/api/use-fresh.ts";
import { Guide } from "#src/art/Guide.tsx";
import type { Me } from "#src/auth/player.tsx";
import { useBottomEdge } from "#src/components/PageBody.tsx";
import { pullControl } from "#src/components/pull-control.tsx";
import { Directed } from "#src/i18n/Directed.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { useReduceMotion } from "#src/motion/settings.ts";
import { Bone, Loading } from "#src/motion/Skeleton.tsx";
import { awayFrom, cliffRoom, opensAt, partsAt, type CliffRoom } from "#src/questify/cliff.ts";
import { Cliff } from "#src/questify/CliffScene.tsx";
import type { Stone } from "#src/questify/journey.ts";
import { PostGround, RoadPost } from "#src/questify/RoadPost.tsx";
import { standingOf } from "#src/questify/standing.ts";
import { useLights } from "#src/questify/use-lit-road.ts";
import { at } from "#src/screens/CharacterStage.tsx";
import { Shade } from "#src/screens/StagePage.tsx";

/** The widest the painting gets: in a larger window the cliff stands in its middle. */
export const WIDEST_CLIFF = 480;

/** Where the page stands on the road, and the way back to the player's own post. */
function usePlace(room: CliffRoom, level: number) {
  const scroll = useRef<ScrollView>(null);
  const [view, setView] = useState(0);
  const [away, setAway] = useState<"up" | "down" | null>(null);
  const moves = useReduceMotion() === false;
  const own = opensAt(room, level, view);
  const first = useRef(own);
  first.current = own;
  // A browser knows no first place of a page: it is taken there before anything is drawn.
  useLayoutEffect(() => {
    if (view > 0) scroll.current?.scrollTo({ y: first.current, animated: false });
  }, [room, view]);
  const back = useCallback(
    () => scroll.current?.scrollTo({ y: first.current, animated: moves }),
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

/** Every post of the road, with a lamp that burns as far as `lit`, and the fennec at the player's own. */
export function Posts({
  room,
  stones,
  lit,
  xp,
  me,
  onOpen,
}: Readonly<{
  room: CliffRoom;
  stones: readonly Stone[];
  lit: number;
  /** All the player has, for how far a post still is. */
  xp: number;
  me: Me;
  onOpen: (level: number) => void;
}>) {
  const lights = useLights(stones.length, lit);
  // Kept from one lamp to the next: only the posts that change are drawn again.
  const posts = useMemo(
    () =>
      stones.flatMap((stone, index) => {
        const light = lights[index];
        const { level, item } = stone;
        const parts = partsAt(room, level, item?.kind === "title");
        // From the last post the road goes on to the tower, and shines with that post's own lamp.
        const next = level < stones.length ? lights[index + 1] : light;
        return light === undefined ? [] : [{ stone, level, light, next, parts }];
      }),
    [stones, room, lights],
  );
  const mine = posts[lit - 1];
  return (
    <>
      {posts.map(({ level, light, next, parts }) => (
        <PostGround
          key={level}
          room={room}
          parts={parts}
          level={level}
          light={light}
          walked={level < lit || lit === stones.length ? (next ?? null) : null}
        />
      ))}
      {posts.map(({ stone, level, light, parts }) => (
        <RoadPost
          key={level}
          stone={stone}
          xp={xp}
          me={me}
          parts={parts}
          standing={standingOf(level, lit)}
          light={light}
          onOpen={onOpen}
        />
      ))}
      {mine === undefined ? null : (
        <Enter key={lit} rise={8} style={[at(mine.parts.guide), s.guide]}>
          <Guide pose="stand" size={mine.parts.guide.height} lively={false} />
        </Enter>
      )}
    </>
  );
}

/** Where the posts will stand, while it is not known yet what they give. */
export function PostBones({ room }: Readonly<{ room: CliffRoom }>) {
  return (
    <Loading>
      <View style={{ height: room.height }}>
        {room.posts.map((_, index) => {
          const { thing } = partsAt(room, index + 1, false);
          return (
            <View key={thing.y} style={at(thing)}>
              <Bone height={thing.height} radius={thing.height / 2} />
            </View>
          );
        })}
      </View>
    </Loading>
  );
}

/**
 * The cliff with the road of levels (FR-706, ADR-844) in the window between the page's head and the bar. It opens where the
 * player stands, between their post and the next.
 */
export function CliffPage({
  place,
  pull,
  children,
}: Readonly<{ place: ReturnType<typeof useRoadPlace>; pull: Pull; children: ReactNode }>) {
  const edge = useBottomEdge();
  const { room, scroll, view, own, onLayout, onScroll } = place;
  const wide = useWindowDimensions().width > room.width;
  return (
    <View onLayout={onLayout} style={s.fill}>
      {view === 0 ? null : (
        <ScrollView
          ref={scroll}
          contentOffset={{ x: 0, y: own }}
          onScroll={onScroll}
          scrollEventThrottle={64}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: edge }}
          {...pullControl(pull, 0, "night")}
        >
          <Directed
            direction="ltr"
            style={[s.cliff, wide && s.framed, { width: room.width, height: room.height }]}
          >
            <Cliff room={room} />
            {children}
          </Directed>
        </ScrollView>
      )}
      <Shade side="top" />
    </View>
  );
}

/** The cliff in this window with this many posts, and where the page stands on it. */
export function useRoadPlace(posts: number, level: number) {
  const width = Math.min(useWindowDimensions().width, WIDEST_CLIFF);
  const room = useMemo(() => cliffRoom(width, posts), [width, posts]);
  return { room, ...usePlace(room, level) };
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  cliff: { alignSelf: "center", overflow: "hidden" },
  framed: { borderRadius: 24 },
  guide: { alignItems: "center", justifyContent: "flex-end" },
});
