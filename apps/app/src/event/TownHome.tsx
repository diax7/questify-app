import { homeBlocks, playerTabs, type HomeKey, type PlayerTab } from "@questify/shared";
import { useIsFocused } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { AddEmailCard } from "#src/account/AddEmailCard.tsx";
import { useSignal } from "#src/api/signal.ts";
import { usePull } from "#src/api/use-fresh.ts";
import { Card } from "#src/components/Card.tsx";
import { Failed } from "#src/components/StateView.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { AlsoOpen } from "#src/event/AlsoOpen.tsx";
import { BeforeStart } from "#src/event/BeforeStart.tsx";
import { GAP } from "#src/event/Coming.tsx";
import { eventName } from "#src/event/event-name.ts";
import { PausedNote } from "#src/event/EventBar.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import { FinaleCelebration } from "#src/event/FinaleCelebration.tsx";
import { Halves } from "#src/event/Halves.tsx";
import { HappeningNow } from "#src/event/HappeningNow.tsx";
import type { Home, RankingAnswer } from "#src/event/home-api.ts";
import { HomeList, useHomeParts, type Inside } from "#src/event/HomeList.tsx";
import type { Around } from "#src/event/around.ts";
import { useAround, type AroundPart } from "#src/event/home-reads.ts";
import { momentOf, poseFor, type Moment } from "#src/event/moment.ts";
import { UNDER_BUTTON } from "#src/event/next-card.ts";
import { NextStep, useCountdown } from "#src/event/NextStep.tsx";
import { noteBalance } from "#src/event/purse.ts";
import { shopClosed } from "#src/event/shop-window.ts";
import { PAGE, type Stage } from "#src/event/stage.ts";
import { Tally } from "#src/event/Tally.tsx";
import { isDark, lightAt, type Light } from "#src/event/town-light.ts";
import { lastLight } from "#src/event/Town.tsx";
import { TownFrame } from "#src/event/TownFrame.tsx";
import { step, TownFront } from "#src/event/TownFront.tsx";
import { WaitingForYou } from "#src/event/WaitingForYou.tsx";
import { WhatYouWin } from "#src/event/WhatYouWin.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { Enter } from "#src/motion/Enter.tsx";
import { Bone, Loading } from "#src/motion/Skeleton.tsx";
import { sounds } from "#src/platform/sound.ts";

type Standing = Extract<Home["standing"], { status: "active" }>;

/** What this event shows this player, and where in it they are. */
type Here = Readonly<{
  home: Home;
  standing: Standing;
  /** The blocks and cards the organizer shows, in their order. */
  shown: readonly HomeKey[];
  tabs: readonly PlayerTab[];
  moment: Moment;
  light: Light;
}>;

function useHere(home: Home | undefined): Here | null {
  const { featureOn, layout } = useEvent();
  if (home?.standing.status !== "active") return null;
  const { standing } = home;
  const shown = homeBlocks(featureOn, layout.home);
  const tabs = playerTabs(featureOn, layout.bar).map((item) => item.tab);
  const moment = momentOf(home, standing, { blocks: shown, tabs });
  const light = lightAt(moment, standing.questsDone, standing.questsTotal);
  return { home, standing, shown, tabs, moment, light };
}

/**
 * What changed behind another screen waits until the player looks at Home again: the lantern a quest lit catches fire, and
 * the points count up, before their eyes.
 */
function useSeen<T>(value: T): T {
  const looked = useIsFocused();
  const seen = useRef(value);
  if (looked) seen.current = value;
  return seen.current;
}

/** What Home reads beside its own answer: only what can have a place on it. */
function useWanted(here: Here | null): readonly AroundPart[] {
  const { featureOn, layout } = useEvent();
  if (here === null) return [];
  const { home, shown, tabs } = here;
  const wants: Readonly<Record<AroundPart, boolean>> = {
    quests: tabs.includes("quests") || layout.content.featured?.kind === "quest",
    held: true,
    sessions: featureOn("agenda"),
    maps: featureOn("maps"),
    news: shown.includes("announcements"),
    photos: home.photoWall,
  };
  return (Object.keys(wants) as AroundPart[]).filter((part) => wants[part]);
}

/** How long the fennec celebrates a lantern that just caught light. */
const CHEER_MS = 2400;

/** True for a moment after another finished quest, with the sound of a lantern when it lit one; never as Home opens. */
function useJustLit(done: number, lit: number): boolean {
  const before = useRef({ done, lit });
  const [cheers, setCheers] = useState(false);
  useEffect(() => {
    const was = before.current;
    before.current = { done, lit };
    if (lit > was.lit) sounds.cue("light");
    if (done <= was.done) return undefined;
    setCheers(true);
    const timer = setTimeout(() => setCheers(false), CHEER_MS);
    return () => clearTimeout(timer);
  }, [done, lit]);
  return cheers;
}

/** The town with the event's name, how far this player is, how long it is until the start or the end, and the fennec. */
function Front({
  here,
  stage,
  card,
}: Readonly<{ here: Here; stage: Stage; card: number | undefined }>) {
  const { t, language } = useI18n();
  const { home, standing, shown, moment, light } = here;
  const { questsDone: done, questsTotal: total } = standing;
  const left = useCountdown(home.event);
  const cheers = useJustLit(done, light.lit);
  return (
    <TownFront
      stage={stage}
      name={textIn(home.event.name, language)}
      dark={isDark(light)}
      card={card}
      pose={cheers ? "cheer" : poseFor(moment, done)}
      facts={
        <>
          {total > 0 && moment !== "before" ? (
            <Tag
              raised
              art={done > 0 ? "lantern-lit" : "lantern-unlit"}
              label={t("town.lit", { done, total })}
            />
          ) : null}
          {shown.includes("countdown") && left !== null ? (
            <Tag raised icon="hourglass-outline" label={left} />
          ) : null}
        </>
      }
    />
  );
}

type PageProps = Readonly<{
  here: Here;
  ranking: RankingAnswer | undefined;
  around: Around;
  refresh: () => void;
}>;

/** Whether the points and the place stand here: not before the first of them, and at the end the card has said them. */
function counts({ standing, moment }: Here): boolean {
  if (moment === "over") return false;
  return moment !== "before" || standing.questsDone + standing.score + standing.pendingPoints > 0;
}

/** Other quests that can be done now, without those this Home names already. */
function OtherQuests({ here }: Readonly<{ here: Here }>) {
  const { layout } = useEvent();
  const { home, shown, tabs, moment } = here;
  if (moment !== "quest" || !tabs.includes("quests")) return null;
  const featured = shown.includes("featured") ? layout.content.featured?.id : undefined;
  const named = [home.upNext?.questId, featured].filter((id): id is string => id !== undefined);
  return <AlsoOpen eventId={home.event.id} named={named} />;
}

/** What is about this player and this minute, the same on every event: it stands before the organizer's blocks. */
function Yours({ here, ranking, around, refresh }: PageProps) {
  const { home, standing, shown, moment } = here;
  const over = moment === "over";
  return (
    <>
      <PausedNote />
      {over ? null : <AddEmailCard />}
      {moment === "before" ? (
        <>
          <BeforeStart />
          <WhatYouWin />
        </>
      ) : null}
      {counts(here) ? <Tally home={home} standing={standing} ranking={ranking} /> : null}
      <HappeningNow
        eventId={home.event.id}
        zone={home.event.timezone}
        sessions={around.sessions ?? []}
        blocks={shown}
        except={moment === "quest" ? home.upNext?.questId : undefined}
      />
      <WaitingForYou
        home={home}
        held={around.held}
        maps={around.maps}
        ended={over}
        refresh={refresh}
      />
      {/* At the end what waits comes first, and the account that keeps it all after it. */}
      {over ? <AddEmailCard /> : null}
      <OtherQuests here={here} />
    </>
  );
}

/** The page is wide enough for two halves beside each other, each as wide as on a phone. */
const TWO_FROM = 700;

const listOf = ({ here: { home, moment, shown }, around, ranking }: PageProps): Inside => ({
  home,
  moment,
  around,
  ranking,
  shown,
});

/** Under the next step on a wide screen. */
function Wide(props: PageProps) {
  return <Halves own={<Yours {...props} />} parts={useHomeParts(listOf(props))} />;
}

/** Under the next step on a phone: first what is about this player, then the organizer's list. */
const Narrow = (props: PageProps) => (
  <View style={s.column}>
    <Yours {...props} />
    <HomeList {...listOf(props)} />
  </View>
);

function Page({ stage, ...props }: PageProps & Readonly<{ stage: Stage }>) {
  const { here, ranking } = props;
  const { home, standing, moment } = here;
  const [card, setCard] = useState<number>();
  return (
    <>
      <Front here={here} stage={stage} card={card} />
      <Enter index={3} style={step}>
        <View onLayout={({ nativeEvent }) => setCard(nativeEvent.layout.height - UNDER_BUTTON)}>
          <NextStep home={home} standing={standing} ranking={ranking} moment={moment} />
        </View>
      </Enter>
      <Enter index={4} style={s.rest}>
        {stage.width < TWO_FROM ? <Narrow {...props} /> : <Wide {...props} />}
      </Enter>
    </>
  );
}

/** Home before the server has answered: the town stands there at once, and the rest follows; or the way to try again. */
function OnTheWay({
  stage,
  failed,
  retry,
}: Readonly<{ stage: Stage; failed: boolean; retry: () => Promise<void> }>) {
  const { language } = useI18n();
  const { eventId, events, knownName } = useEvent();
  const listed = events?.find((event) => event.id === eventId);
  const stuck = useSignal() === "lost" || failed;
  return (
    <>
      <TownFront
        stage={stage}
        name={listed === undefined ? (knownName ?? "") : eventName(listed, language)}
        dark={isDark(lastLight(eventId))}
        // Without an answer the card brings its own picture, and its button stands in view on the smallest phone.
        pose={stuck ? null : "soon"}
      />
      <View style={[step, stuck ? s.higher : null]}>
        {stuck ? (
          <Card>
            <Failed size="section" onRetry={retry} />
          </Card>
        ) : (
          <Loading>
            <Bone height={154} radius={24} />
            <Bone height={104} radius={20} />
          </Loading>
        )}
      </View>
    </>
  );
}

/** Points that can still be spent stand in the bar of every tab. */
function useNoteBalance(eventId: string, here: Here | null): void {
  const spendable =
    here === null || shopClosed(here.home.shopWindow) ? null : here.standing.balance;
  const known = here !== null;
  useEffect(() => {
    if (known) noteBalance(eventId, spendable);
  }, [eventId, known, spendable]);
}

/**
 * An event's Home for a player who is in (FR-801, ADR-844): the town their quests light, the event's name on its road, the
 * fennec beside the one next step, where they stand, what runs now and what waits for them, and then the organizer's
 * blocks in the organizer's order. `home` is left out while it is on its way.
 */
export function TownHome({
  home,
  failed,
  ranking,
  again,
}: Readonly<{
  home: Home | undefined;
  /** It could not be read, and there is nothing to show from before. */
  failed: boolean;
  ranking: RankingAnswer | undefined;
  again: () => Promise<void>;
}>) {
  const { eventId, refreshSponsors } = useEvent();
  const now = useHere(home);
  useNoteBalance(eventId, now);
  const here = useSeen(now);
  const { around, again: aroundAgain } = useAround(
    eventId,
    useWanted(here),
    here?.home.event.statusNow,
  );
  const everything = useCallback(() => {
    refreshSponsors();
    return Promise.all([again(), aroundAgain()]);
  }, [again, aroundAgain, refreshSponsors]);
  const pull = usePull(everything);
  return (
    <>
      <TownFrame eventId={eventId} light={here?.light} pull={pull}>
        {(stage) =>
          here === null ? (
            <OnTheWay stage={stage} failed={failed} retry={again} />
          ) : (
            <Page
              stage={stage}
              here={here}
              ranking={ranking}
              around={around}
              refresh={() => void everything()}
            />
          )
        }
      </TownFrame>
      {here === null ? null : <FinaleCelebration eventId={eventId} home={here.home} />}
    </>
  );
}

const s = StyleSheet.create({
  higher: { marginTop: 20 },
  rest: { paddingHorizontal: PAGE, paddingTop: GAP },
  column: { gap: GAP, width: "100%", maxWidth: 760, alignSelf: "center" },
});
