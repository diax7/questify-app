import Ionicons from "@expo/vector-icons/Ionicons";
import {
  EXPEDITION as c,
  formatNumber,
  type QuestifyQuest,
  type QuestifyQuests,
} from "@questify/shared";
import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { useSignal } from "#src/api/signal.ts";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART } from "#src/art/meaning.ts";
import { ART } from "#src/art/registry.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { Meter } from "#src/components/Meter.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { NightPlace, OnSand } from "#src/home/NightPlace.tsx";
import { RoadSign } from "#src/home/RoadSign.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { useSwing } from "#src/motion/Breathe.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { Bone, Loading } from "#src/motion/Skeleton.tsx";
import { wordsIn } from "#src/questify/PassportSection.tsx";
import { fetchQuestifyQuests } from "#src/questify/questify-api.ts";
import { useQuestifySync } from "#src/questify/QuestifySyncProvider.tsx";
import { kindOf, missing, nearest, openFirst } from "#src/questify/quest-kind.ts";
import { clampedProgress, endsIn } from "#src/questify/stamps.ts";
import { useRead } from "#src/questify/use-read.ts";

/** The laurel's width, its width over its height, and how far its light reaches. */
const HERO = 112;
const LAUREL = 288 / 246;
const LIGHT = 156;

/** The season's laurel in the night over its quests, the one light of the page. */
function Laurel() {
  const swing = useSwing(true);
  return (
    <View style={s.laurel}>
      <Animated.Image
        accessible={false}
        importantForAccessibility="no"
        source={ART["light-lantern"]}
        fadeDuration={0}
        style={[
          s.light,
          { opacity: swing.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0.8] }) },
        ]}
      />
      <Art name={IDEA_ART.season} size={HERO} aspect={LAUREL} />
    </View>
  );
}

/** What the quest pays, and a check once it is paid. */
function Pay({ quest: { xp, done } }: Readonly<{ quest: QuestifyQuest }>) {
  const { t, language } = useI18n();
  return done ? (
    <Tag tone="good" art={IDEA_ART.done} label={t("questifyQuests.done")} />
  ) : (
    <AppText variant="label" style={s.xp}>
      {t("questifyQuests.xp", { xp: formatNumber(xp, language) })}
    </AppText>
  );
}

const isLast = (quest: QuestifyQuest): boolean => !quest.done && missing(quest) === 1;
const LAST = { variant: "label" } as const;

/** What a quest pays and how far it is, over its bar. One step is done or not: there is no way to show. */
function Way({ quest, said }: Readonly<{ quest: QuestifyQuest; said: string }>) {
  const { progress, target, done } = quest;
  const counts = target > 1;
  return (
    <>
      <View style={s.line}>
        <Pay quest={quest} />
        {counts ? (
          <AppText {...(isLast(quest) ? LAST : { muted: true })} style={s.way}>
            {said}
          </AppText>
        ) : null}
      </View>
      {counts ? (
        <View aria-hidden>
          <Meter value={progress} goal={target} label="" tone={done ? "pine" : "gold"} />
        </View>
      ) : null}
    </>
  );
}

/** How far a quest is: "2 of 6", or that one is all it still needs. */
function useWay(quest: QuestifyQuest): string {
  const { t, language } = useI18n();
  const { progress, target } = quest;
  if (isLast(quest)) return t("me.oneLeft");
  return t("questifyQuests.progress", {
    progress: formatNumber(clampedProgress(progress, target), language),
    target: formatNumber(target, language),
  });
}

/** One quest: what it counts as a picture, how far it is, and what it pays. A tap goes to where it is done. */
function QuestCard({ quest, next }: Readonly<{ quest: QuestifyQuest; next: boolean }>) {
  const { language, rtl } = useI18n();
  const { art, to } = kindOf(quest.metric);
  const { done } = quest;
  const way = useWay(quest);
  const title = wordsIn(quest.title, language);
  const goes = to === null || done ? undefined : () => router.navigate(to);
  return (
    <Card style={[s.card, next && s.next]} onPress={goes}>
      <Art name={art} size={56} />
      <View style={s.words}>
        <AppText variant="title" style={s.title}>
          {title}
        </AppText>
        <Way quest={quest} said={way} />
      </View>
      {goes === undefined ? null : (
        <Ionicons
          name={rtl ? "chevron-back" : "chevron-forward"}
          size={18}
          color={c.shade}
          aria-hidden
        />
      )}
    </Card>
  );
}

type Listed = Readonly<{
  /** The quest of the page that is nearest to its end: its card shines. */
  next: QuestifyQuest | null;
  from: number;
}>;

/** Quests that belong together, one arriving after the other. */
const Quests = ({
  quests,
  next,
  from,
}: Listed & Readonly<{ quests: readonly QuestifyQuest[] }>) => (
  <View style={s.quests}>
    {openFirst(quests).map((quest, index) => (
      <Enter key={quest.id} index={from + index}>
        <QuestCard quest={quest} next={quest.id === next?.id} />
      </Enter>
    ))}
  </View>
);

/** The page while its quests are on their way: the laurel over cards without words. */
const Outline = () => (
  <View style={s.all}>
    <Laurel />
    <Loading>
      {["68%", "54%", "76%"].map((width) => (
        <Card key={width} style={s.card}>
          <Bone width={56} height={56} radius={18} />
          <View style={s.words}>
            <Bone width={width as "68%"} height={18} radius={9} />
            <Bone width="34%" height={14} radius={7} />
            <Bone height={10} radius={5} />
          </View>
        </Card>
      ))}
    </Loading>
  </View>
);

type Campaign = QuestifyQuests["seasonal"][number]["campaign"];

/** When a season ends, for as long as that is still to come. */
function EndsAt({ campaign }: Readonly<{ campaign: Campaign }>) {
  const { t } = useI18n();
  const left = endsIn(campaign.endsAt, new Date());
  return left === null ? null : (
    <View>
      <Tag tone="hot" label={t(left.key, { days: left.days })} />
    </View>
  );
}

/** The season that runs, named under its laurel; one more that runs at the same time has a sign like any part. */
function Seasonal({
  seasonal: { campaign, quests },
  first,
  next,
}: Readonly<{
  seasonal: QuestifyQuests["seasonal"][number];
  first: boolean;
  next: Listed["next"];
}>) {
  const { language } = useI18n();
  const name = wordsIn(campaign.name, language);
  return (
    <View style={s.season}>
      {first ? (
        <View style={s.named}>
          <AppText variant="display" accessibilityRole="header" style={s.name}>
            {name}
          </AppText>
          <EndsAt campaign={campaign} />
        </View>
      ) : (
        <RoadSign title={name}>
          <EndsAt campaign={campaign} />
        </RoadSign>
      )}
      <Quests quests={quests} next={next} from={first ? 1 : 0} />
    </View>
  );
}

const isEmpty = ({ alwaysOn, seasonal }: QuestifyQuests) =>
  alwaysOn.length === 0 && seasonal.length === 0;

function All({ quests }: Readonly<{ quests: QuestifyQuests }>) {
  const { t } = useI18n();
  const { alwaysOn, seasonal } = quests;
  if (isEmpty(quests)) {
    return (
      <>
        <Laurel />
        <OnSand>
          <StateView
            size="section"
            title={t("questifyQuests.empty")}
            action={{ label: t("nav.explore"), onPress: () => router.navigate("/explore") }}
          />
        </OnSand>
      </>
    );
  }
  const next = nearest([...seasonal.flatMap((one) => one.quests), ...alwaysOn]);
  return (
    <View style={s.all}>
      <Laurel />
      {seasonal.map((one, index) => (
        <Seasonal key={one.campaign.id} seasonal={one} first={index === 0} next={next} />
      ))}
      {alwaysOn.length === 0 ? null : seasonal.length === 0 ? (
        <Quests quests={alwaysOn} next={next} from={1} />
      ) : (
        <View style={s.season}>
          <RoadSign title={t("questifyQuests.alwaysOn")} />
          <Quests quests={alwaysOn} next={next} from={3} />
        </View>
      )}
    </View>
  );
}

/**
 * Questify's own quests (FR-710, FR-711): the season that runs with what it asks, then what can always be done. They are
 * met at the signpost of the crossroads, by night like the daily games.
 */
export function QuestifyQuestsScreen() {
  const { t } = useI18n();
  const { syncNow, version } = useQuestifySync();
  useFocusEffect(
    useCallback(() => {
      syncNow();
    }, [syncNow]),
  );
  const read = useRead(() => fetchQuestifyQuests(api.session), [version]);
  const lost = useSignal() === "lost";
  const failed = read.data === null && (read.failed || lost);
  // Without a list there is only one thing to say, and it stands on the sand of the crossing.
  const bare = read.data === null ? failed : isEmpty(read.data);
  const page = (
    <Loaded read={read} outline={<Outline />}>
      {(quests) => <All quests={quests} />}
    </Loaded>
  );
  return (
    <Screen
      title={t("questifyQuests.title")}
      back="/home"
      tone="night"
      backdrop={<NightPlace corner={bare ? "crossing" : "signpost"} />}
      scroll
      pull={read}
    >
      {failed ? <OnSand>{page}</OnSand> : page}
    </Screen>
  );
}

const s = StyleSheet.create({
  all: { alignSelf: "center", width: "100%", maxWidth: 560, gap: 22, paddingBottom: 12 },
  // The room over it is what its light needs before the page ends under the header.
  laurel: { alignItems: "center", paddingTop: 20, marginBottom: -10 },
  light: {
    position: "absolute",
    width: LIGHT,
    height: LIGHT,
    top: 20 + (HERO / LAUREL - LIGHT) / 2,
  },
  season: { gap: 14 },
  named: { alignItems: "center", gap: 8 },
  name: { fontSize: 25, lineHeight: 36, textAlign: "center" },
  quests: { gap: 10 },
  card: { flexDirection: "row", alignItems: "center", gap: 14, padding: 14, minHeight: 84 },
  // The one that shines, with the golden edge of a word that was found.
  next: { borderColor: c.gold, boxShadow: `0 0 0 1.5px ${c.gold}, 0 0 18px 3px #E8BC7066` },
  words: { flex: 1, gap: 6 },
  line: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    minHeight: 26,
  },
  title: { fontSize: 17, lineHeight: 25 },
  way: { fontSize: 13, lineHeight: 19 },
  xp: { fontSize: 15, lineHeight: 22, color: c.brassInk },
});
