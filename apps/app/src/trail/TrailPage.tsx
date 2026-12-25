import { EXPEDITION as c } from "@questify/shared";
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { keyValueStore } from "#src/api/app-session.ts";
import { usePull } from "#src/api/use-fresh.ts";
import { Button } from "#src/components/Controls.tsx";
import { RoundButton } from "#src/components/RoundButton.tsx";
import { OnTone } from "#src/components/Tone.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import { EventScreen } from "#src/event/EventScreen.tsx";
import type { SponsorLookup } from "#src/event/sponsors.ts";
import { PAGE } from "#src/event/stage.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { Lit } from "#src/trail/Lit.tsx";
import { QuestRows } from "#src/trail/QuestRows.tsx";
import { TrailList } from "#src/trail/TrailList.tsx";
import { noteTrail } from "#src/trail/trail-memory.ts";
import { CLEAR } from "#src/trail/trail-view.ts";
import { useSpeech } from "#src/trail/use-speech.ts";
import { useSteady, type Shown } from "#src/trail/use-standing.ts";
import { useWayOn } from "#src/trail/use-way-on.ts";

type Size = Readonly<{ width: number; height: number }>;

/**
 * The night the road lies in, under the count of the lanterns that burn. Its size is taken before the first picture, so what
 * it holds comes together with the count, and is not taken anew while it is hidden.
 */
export function Night({
  count,
  footed = false,
  children,
}: Readonly<{
  count: ReactNode;
  /** The page has an action under it. */
  footed?: boolean;
  children: (size: Size) => ReactNode;
}>) {
  const night = useRef<View>(null);
  const [size, setSize] = useState<Size>();
  const keep = useCallback(({ width, height }: Size) => {
    if (width === 0 || height === 0) return;
    setSize((now) => (now?.width === width && now.height === height ? now : { width, height }));
  }, []);
  useLayoutEffect(() => {
    if (night.current !== null) keep(night.current.getBoundingClientRect());
  }, [keep]);
  return (
    <>
      <View style={s.sides}>{count}</View>
      <View
        ref={night}
        style={[s.night, footed && s.footed]}
        onLayout={({ nativeEvent }) => keep(nativeEvent.layout)}
      >
        <OnTone tone="night">{size === undefined ? null : children(size)}</OnTone>
      </View>
    </>
  );
}

/** The Quests tab with an event's quests: the trail, or the same quests as a list. */
export function TrailPage({
  sponsors,
  again,
  onOpen,
  ...shown
}: Shown &
  Readonly<{
    sponsors: SponsorLookup;
    again: () => Promise<void>;
    onOpen: (questId: string) => void;
  }>) {
  const { t } = useI18n();
  const { eventId, layout } = useEvent();
  const { view, next, over, open, listed, lanterns, done, total } = useSteady(shown);
  const speech = useSpeech(view);
  const pull = usePull(again);
  const way = useWayOn(over ? "over" : "all");
  const lit = <Lit done={done} total={total} />;
  const shared = { categories: view.categories, speech, sponsors, pull, onOpen };
  return (
    <EventScreen
      flush
      title={t("nav.quests")}
      action={
        <RoundButton
          icon={listed ? "trail-sign-outline" : "list-outline"}
          label={t(listed ? "town.showTrail" : "market.list")}
          mirror={!listed}
          onPress={() => void noteTrail(keyValueStore, eventId, { list: !listed })}
        />
      }
      footer={over ? <Foot {...way} /> : undefined}
    >
      {listed ? (
        <QuestRows {...shared} head={lit} grid={layout.looks.quests === "grid"} />
      ) : (
        <Night count={lit} footed={over}>
          {(size) => (
            <TrailList
              {...shared}
              size={size}
              next={next}
              open={open}
              lanterns={lanterns}
              way={over ? undefined : way}
            />
          )}
        </Night>
      )}
    </EventScreen>
  );
}

/** The page draws to the edge, so its one action keeps its own sides, and clear of the Scan button that rises from the bar. */
const Foot = (way: Parameters<typeof Button>[0]) => (
  <View style={[s.sides, s.foot]}>
    <Button {...way} />
  </View>
);

/** The colour of the sand by night, where its picture has not come yet. */
const SAND = "#54391E";

const s = StyleSheet.create({
  sides: { paddingHorizontal: PAGE },
  /** With the 14 a page leaves under its action, as much air over Scan as the road keeps (`CLEAR`). */
  foot: { paddingBottom: CLEAR - 14 },
  /** The night lies on the line of the foot, without the page's gap between them. */
  footed: { marginBottom: -8 },
  night: {
    flex: 1,
    overflow: "hidden",
    borderTopStartRadius: 26,
    borderTopEndRadius: 26,
    backgroundColor: SAND,
    borderTopWidth: 1,
    borderColor: c.edge,
  },
});
