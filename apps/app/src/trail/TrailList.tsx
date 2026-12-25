import { useCallback, useMemo, useState } from "react";
import {
  FlatList,
  Platform,
  StyleSheet,
  View,
  useWindowDimensions,
  type ViewStyle,
} from "react-native";
import type { Pull } from "#src/api/use-fresh.ts";
import type { ArtName } from "#src/art/registry.ts";
import { pullControl } from "#src/components/pull-control.tsx";
import type { StateAction } from "#src/components/StateView.tsx";
import type { Category, Quest } from "#src/event/quests-api.ts";
import type { SponsorLookup } from "#src/event/sponsors.ts";
import { beat } from "#src/motion/timing.ts";
import { BackToNext } from "#src/trail/BackToNext.tsx";
import { Ground, pieceOf } from "#src/trail/Ground.tsx";
import { RoadRow } from "#src/trail/RoadRow.tsx";
import { LARGEST } from "#src/trail/Scene.tsx";
import type { Speech } from "#src/trail/stop-state.ts";
import { trailOf, type TrailItem } from "#src/trail/trail-items.ts";
import { playingOf, takesPart } from "#src/trail/trail-light.ts";
import { endOf, openingOf, placeOf } from "#src/trail/trail-view.ts";
import { useFolds } from "#src/trail/use-folds.ts";
import { useFollow } from "#src/trail/use-follow.ts";
import type { Lanterns } from "#src/trail/use-lanterns.ts";
import { useRoad } from "#src/trail/use-road.ts";

/** The part of the screen the trail has. */
type Size = Readonly<{ width: number; height: number }>;

/** The road keeps to a column: a phone's width less its sides, and on a large screen no more than the eye can follow. */
export const columnOf = (width: number): number => Math.min(480, width - 36);

/** From here on there is room for a picture beside the column. */
const WIDE = 744;
const THINGS: readonly ArtName[] = [
  "prop-palm",
  "prop-pots",
  "prop-arch",
  "prop-crates",
  "prop-well",
  "prop-palms",
  "prop-cushions",
  "prop-rocks",
];
/** What stands beside the road at a row: something at every second stop. */
const besideOf = (width: number, index: number): ArtName | undefined =>
  width < WIDE || index % 2 === 0 ? undefined : THINGS[((index - 1) / 2) % THINGS.length];

/** What a trail is made of. */
type Made = Readonly<{
  size: Size;
  categories: readonly Category[];
  /** The next stop. */
  next: Quest | null;
  /** Every quest is finished. */
  open: boolean;
  lanterns: Lanterns;
  speech: Speech;
  sponsors: SponsorLookup;
}>;

/** The rows of the road, and what moves among them while a lantern catches light. */
function useRows({ size, categories, next, open, lanterns, speech, sponsors }: Made) {
  const view = size.height;
  const width = columnOf(size.width);
  const words = Math.min(LARGEST, Math.max(1, useWindowDimensions().fontScale));
  const { kindled, still } = lanterns;
  const nextId = next?.id ?? null;
  const { stages, fold } = useFolds(categories, nextId, kindled?.id ?? null);
  const laidFor = useCallback(
    (height: number) =>
      trailOf({ stages, nextId, open, speech, sponsors, width, words, view: height }),
    [stages, nextId, open, speech, sponsors, width, words],
  );
  // Only a road shorter than the screen is laid out for its height. A longer one is not drawn anew while that changes.
  const long = useMemo(() => laidFor(0), [laidFor]);
  const items = useMemo(() => (endOf(long) < view ? laidFor(view) : long), [laidFor, long, view]);
  const playing = useMemo(
    () =>
      kindled === null || still
        ? undefined
        : playingOf(kindled, { items, stages: categories, open, width, words }),
    [kindled, still, items, categories, open, width, words],
  );
  return { items, playing, fold, width, words };
}

/** The trail (FR-221, ADR-844): a road of lanterns by night, one row at a time. */
export function TrailList({
  way,
  pull,
  onOpen,
  ...made
}: Made &
  Readonly<{
    /** Where a player goes who has finished everything. */
    way: StateAction | undefined;
    pull: Pull;
    onOpen: (questId: string) => void;
  }>) {
  const { size, next, open, lanterns } = made;
  const view = size.height;
  const { items, playing, fold, width, words } = useRows(made);
  const [opening] = useState(() => openingOf(items, open, view));
  const spot = items.find((item) => item.kind === "stop" && item.row.next)?.row ?? null;
  const piece = pieceOf(size.width);
  const road = useRoad({ view, piece, next: spot, opens: opening.y });
  useFollow(road, { items, open, view, ...lanterns });

  const renderItem = useCallback(
    ({ item, index }: Readonly<{ item: TrailItem; index: number }>) => (
      <RoadRow
        item={item}
        beside={besideOf(size.width, index)}
        width={width}
        words={words}
        open={open}
        way={way}
        playing={playing !== undefined && takesPart(item, playing) ? playing : undefined}
        onOpen={onOpen}
        onFold={fold}
      />
    ),
    [size.width, width, words, open, way, playing, onOpen, fold],
  );
  const back = () => {
    const goal = placeOf(items, open, view);
    if (goal === null) return;
    if (lanterns.still) road.jump(goal);
    else road.glide(goal, { duration: beat.fly });
  };
  return (
    <View style={s.fill}>
      <FlatList
        ref={road.list}
        data={items}
        renderItem={renderItem}
        keyExtractor={keyOf}
        getItemLayout={placeInList}
        {...startOfList(opening.row, road.begun)}
        maxToRenderPerBatch={6}
        windowSize={5}
        // The light of a lantern reaches over the edge of its row.
        removeClippedSubviews={false}
        contentContainerStyle={ENDS_AT_ITS_SIDES}
        ListHeaderComponent={
          <View style={{ height: items[0]?.row.top }}>
            <Ground width={size.width} height={Math.max(view, endOf(items))} near={road.near} />
          </View>
        }
        {...road.watches}
        {...pullControl(pull)}
      />
      <BackToNext quest={next} away={lanterns.kindled === null ? road.away : null} onPress={back} />
    </View>
  );
}

/**
 * The row the list starts at, and how many it draws at once. React Native Web's list draws nothing at its very top when it
 * was told to start further down, so there it is told otherwise as soon as it has gone there. From then on only its first
 * row stays drawn for good.
 */
const startOfList = (row: number, begun: boolean) =>
  begun
    ? { initialScrollIndex: 0, initialNumToRender: 1 }
    : { initialScrollIndex: row, initialNumToRender: 8 };

/**
 * What reaches over the side of the road, such as the light of a lamp, ends there. A browser would let the whole road be
 * pushed that far to see it, and does so by itself to bring something into view.
 */
const ENDS_AT_ITS_SIDES =
  Platform.OS === "web" ? ({ overflowX: "clip" } as unknown as ViewStyle) : undefined;

const keyOf = (item: TrailItem): string => item.id;
const placeInList = (items: ArrayLike<TrailItem> | null | undefined, index: number) => {
  const row = items?.[index]?.row;
  return { index, offset: row?.top ?? 0, length: row?.height ?? 0 };
};

const s = StyleSheet.create({ fill: { flex: 1 } });
