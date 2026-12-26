import { useMemo, type ReactNode } from "react";
import { ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import type { Pull } from "#src/api/use-fresh.ts";
import { Guide } from "#src/art/Guide.tsx";
import type { Me } from "#src/auth/player.tsx";
import { useBottomEdge } from "#src/components/PageBody.tsx";
import { pullControl } from "#src/components/pull-control.tsx";
import { Directed } from "#src/i18n/Directed.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { Bone, Loading } from "#src/motion/Skeleton.tsx";
import { partsAt, type CliffRoom } from "#src/questify/cliff.ts";
import { Cliff } from "#src/questify/CliffScene.tsx";
import type { Stone } from "#src/questify/journey.ts";
import { PostGround, RoadPost } from "#src/questify/RoadPost.tsx";
import { standingOf } from "#src/questify/standing.ts";
import { useLights } from "#src/questify/use-lit-road.ts";
import type { useRoadPlace } from "#src/questify/use-road-place.ts";
import { at } from "#src/screens/CharacterStage.tsx";
import { Shade } from "#src/screens/StagePage.tsx";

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
          scrollEventThrottle={16}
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

const s = StyleSheet.create({
  fill: { flex: 1 },
  cliff: { alignSelf: "center", overflow: "hidden" },
  framed: { borderRadius: 24 },
  guide: { alignItems: "center", justifyContent: "flex-end" },
});
