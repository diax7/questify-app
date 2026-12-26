import { EXPEDITION as c, type LevelRewards } from "@questify/shared";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import type { Pull } from "#src/api/use-fresh.ts";
import { usePlayer, type Me } from "#src/auth/player.tsx";
import { Halves } from "#src/components/Halves.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { NightBar } from "#src/components/NightBar.tsx";
import { useBottomEdge } from "#src/components/PageBody.tsx";
import { pullControl } from "#src/components/pull-control.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { Segmented } from "#src/components/Segmented.tsx";
import { SignalFrame } from "#src/components/SignalStrip.tsx";
import { OnTone } from "#src/components/Tone.tsx";
import { Bell } from "#src/event/EventBar.tsx";
import { PAGE } from "#src/event/stage.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { Bone } from "#src/motion/Skeleton.tsx";
import { OwnAchievements, useAchievements } from "#src/questify/AchievementsSection.tsx";
import { levelOfRewards, nextReward, stonesOf } from "#src/questify/journey.ts";
import { LevelBar } from "#src/questify/LevelBar.tsx";
import { CliffPage, PostBones, Posts } from "#src/questify/LevelRoad.tsx";
import { PostSheet } from "#src/questify/PostSheet.tsx";
import { ProfileGate } from "#src/questify/ProfileGate.tsx";
import { fetchLevelRewards } from "#src/questify/questify-api.ts";
import { useRoadPlace } from "#src/questify/use-road-place.ts";
import { useQuestifySync } from "#src/questify/QuestifySyncProvider.tsx";
import { useLitRoad } from "#src/questify/use-lit-road.ts";
import { useRead } from "#src/questify/use-read.ts";
import { CEILING } from "#src/screens/CharacterStage.tsx";
import { COLUMN, LAP, StageHead } from "#src/screens/StagePage.tsx";

/** How many posts the road has as long as nobody has said otherwise. */
const POSTS = 30;
/** How high the bar over the road is. */
const BAR = 64;

type RoadProps = Readonly<{
  me: Me;
  place: ReturnType<typeof useRoadPlace>;
  pull: Pull;
  /** How far the lamps burn; null until it is known what the player has seen of them. */
  lit: number | null;
}>;

/** The road with everything on it, under the player's level and what they have on the way to the next. */
function Road({ rewards, me, place, pull, lit }: RoadProps & Readonly<{ rewards: LevelRewards }>) {
  const [open, setOpen] = useState<number | null>(null);
  const stones = useMemo(() => stonesOf(rewards), [rewards]);
  return (
    <>
      <View style={[s.column, s.bar]}>
        <LevelBar
          rewards={rewards}
          next={nextReward(stones)}
          me={me}
          away={place.away}
          onPlace={place.back}
          onNext={setOpen}
        />
      </View>
      <CliffPage place={place} pull={pull}>
        {lit === null ? (
          <PostBones room={place.room} />
        ) : (
          <Posts
            key={stones.length}
            room={place.room}
            stones={stones}
            lit={lit}
            xp={rewards.level.xp}
            me={me}
            onOpen={setOpen}
          />
        )}
      </CliffPage>
      <PostSheet
        stone={stones.find((stone) => stone.level === open) ?? null}
        me={me}
        mine={levelOfRewards(rewards)}
        onClose={() => setOpen(null)}
      />
    </>
  );
}

/** The cliff itself needs no answer: it is there at once, with the outline of what will stand on it. */
const RoadToCome = ({ place, pull }: Pick<RoadProps, "place" | "pull">) => (
  <>
    <View style={[s.column, s.bar]}>
      <Bone height={BAR} radius={16} />
    </View>
    <CliffPage place={place} pull={pull}>
      <PostBones room={place.room} />
    </CliffPage>
  </>
);

/** The first half: how far the player has come, and the road up the cliff. */
function Levels({ me }: Readonly<{ me: Me }>) {
  const { version } = useQuestifySync();
  const read = useRead(() => fetchLevelRewards(api.session), [version]);
  const level = read.data?.level.number ?? me.questify?.level ?? 1;
  const lit = useLitRoad(level);
  const place = useRoadPlace(read.data?.levels.length ?? POSTS, lit ?? level);
  return (
    <OnTone tone="night">
      <Loaded read={read} outline={<RoadToCome place={place} pull={read} />}>
        {(rewards) => <Road rewards={rewards} me={me} place={place} pull={read} lit={lit} />}
      </Loaded>
    </OnTone>
  );
}

/** The second half: the achievements, on paper, as on their own page. */
function Medals() {
  const { version } = useQuestifySync();
  const read = useAchievements([version]);
  const edge = useBottomEdge();
  return (
    <ScrollView
      style={s.paper}
      contentContainerStyle={[s.column, s.rows, { paddingBottom: 24 + edge }]}
      {...pullControl(read)}
    >
      <OwnAchievements read={read} />
    </ScrollView>
  );
}

function Own({ me }: Readonly<{ me: Me }>) {
  const { t } = useI18n();
  const [half, setHalf] = useState<"levels" | "achievements">("levels");
  const { syncNow } = useQuestifySync();
  useFocusEffect(
    useCallback(() => {
      syncNow();
    }, [syncNow]),
  );
  return (
    <View style={s.page}>
      <NightBar />
      <SignalFrame>
        <StageHead head={{ title: t("nav.journey"), action: <Bell /> }} />
        <OnTone tone="night">
          <View style={[s.column, s.halves]}>
            <Segmented
              label={t("nav.journey")}
              choices={[
                { id: "levels", label: t("me.levels") },
                { id: "achievements", label: t("achievements.title") },
              ]}
              chosen={half}
              onChoose={setHalf}
            />
          </View>
        </OnTone>
        <Halves shows={half} halves={{ levels: <Levels me={me} />, achievements: <Medals /> }} />
      </SignalFrame>
    </View>
  );
}

/**
 * Journey (T-404d, ADR-767, ADR-844), the fourth tab outside events: the road of levels with everything a level gives, and
 * the achievements beside it. Nothing on it has a price. Signed out, it asks for a sign-in like every tab about the player.
 */
export function JourneyScreen() {
  const { t } = useI18n();
  const { state } = usePlayer();
  const me = state.status === "signed_in" ? state.me : undefined;
  if (me !== undefined) return <Own key={me.id} me={me} />;
  return (
    <Screen title={t("nav.journey")} scroll>
      <ProfileGate />
    </Screen>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: CEILING },
  column: { width: "100%", maxWidth: COLUMN, alignSelf: "center", paddingHorizontal: PAGE },
  halves: { paddingTop: 10, paddingBottom: 12 },
  bar: { paddingBottom: 12 },
  paper: {
    flex: 1,
    borderTopStartRadius: LAP,
    borderTopEndRadius: LAP,
    backgroundColor: c.paper,
  },
  rows: { paddingTop: 20 },
});
