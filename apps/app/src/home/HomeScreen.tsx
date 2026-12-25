import type { MessageKey } from "@questify/shared";
import { useLocalSearchParams } from "expo-router";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { IDEA_ART } from "#src/art/meaning.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { Note } from "#src/components/Note.tsx";
import { HomeBar } from "#src/home/HomeBar.tsx";
import { HomeBlock } from "#src/home/HomeBlock.tsx";
import { homeLayoutOf, showsDaily, shownParts } from "#src/home/home-layout.ts";
import { AtSignpost, JoinStart } from "#src/home/JoinStart.tsx";
import { MissingCard } from "#src/home/MissingCard.tsx";
import { NowCard, NowOutline, first } from "#src/home/NowCard.tsx";
import { useNotices, type Notice } from "#src/home/PlatformNotices.tsx";
import { PublicTonight } from "#src/home/PublicTonight.tsx";
import { RoadFrame } from "#src/home/RoadFrame.tsx";
import { notesRoom, type Looks, type Road } from "#src/home/road.ts";
import { SkyWords } from "#src/home/SkyWords.tsx";
import { tilesOf } from "#src/home/TodayStrip.tsx";
import { usePlatform } from "#src/home/use-home-config.ts";
import { useHome, type HomeData } from "#src/home/use-home.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { Loading } from "#src/motion/Skeleton.tsx";

/** Why somebody was sent here from another page: operator mode after the owner took them off, an event that is gone. */
const SENT: Readonly<Record<string, MessageKey>> = {
  operatorRemoved: "operator.removed",
  rehearsalEnded: "rehearsal.ended",
  eventUnavailable: "event.unavailable",
};

/** What is said between the gate and the first card: that play is paused, and once why somebody was sent here. */
function useSaid(ended: boolean): readonly Pick<Notice, "art" | "text">[] {
  const { t } = useI18n();
  const paused = useNotices("pause");
  const { notice } = useLocalSearchParams<{ notice?: string }>();
  const key = ended ? "signIn.sessionEnded" : SENT[notice ?? ""];
  return key === undefined ? paused : [...paused, { art: IDEA_ART.shut, text: t(key) }];
}

type SaidProps = Readonly<{ said: ReturnType<typeof useSaid> }>;

function Said({ said }: SaidProps) {
  return said.length === 0 ? null : (
    <View style={[first, s.said]}>
      {said.map(({ art, text }) => (
        <Note key={text} art={art} text={text} alert />
      ))}
    </View>
  );
}

/** What stands before the gate: the event that is on, the way into one, or its place while nobody knows yet. */
function Gate({
  road,
  ended,
  said,
  home: { now, clock, known, missing },
}: SaidProps & Readonly<{ road: Road; ended: boolean; home: HomeData }>) {
  const arrived = <Said said={said} />;
  if (now !== null) return <NowCard key={now.event.id} {...{ now, clock, road, arrived }} />;
  if (known) return <JoinStart road={road} ended={ended} arrived={arrived} />;
  return (
    <>
      <SkyWords road={road} title="" />
      {arrived}
      {missing ? null : (
        <View style={first}>
          <Loading>
            <NowOutline road={road} />
          </Loading>
        </View>
      )}
    </>
  );
}

/** Everything under the first card, in the platform's order. */
function Below({ home }: Readonly<{ home: HomeData }>) {
  const { state } = usePlayer();
  const { blocks, banner } = homeLayoutOf(usePlatform().config);
  const notices = useNotices("news").length;
  const me = state.status === "signed_in" ? state.me : undefined;
  const parts = shownParts(blocks, {
    signedIn: state.status === "signed_in",
    atGate: home.now !== null,
    slides: banner.length,
    notices,
    invitations: home.invitations.length,
    operator: home.operator.length,
    others: home.others.length,
    tiles:
      state.status === "signed_in"
        ? tilesOf(me?.dailyStreak != null, home.daily, home.missing)
        : [],
  });
  return (
    <>
      {parts.map((part, index) => (
        <HomeBlock
          key={part.kind === "block" ? part.block : part.tiles[0]}
          index={index + 3}
          part={part}
          banner={banner}
          home={home}
        />
      ))}
    </>
  );
}

/** Where the page stands: at the gate of the event it is about, at the signpost without one, or where nothing was read. */
function looksOf({ known, now, missing }: HomeData): Looks {
  if (known) return now === null ? "signpost" : "gate";
  return missing ? "shut" : "gate";
}

function Home() {
  const { state } = usePlayer();
  const ended = state.status === "signed_out" && state.ended;
  const home = useHome(showsDaily(homeLayoutOf(usePlatform().config).blocks));
  const said = useSaid(ended);
  const { width, fontScale } = useWindowDimensions();
  const looks = looksOf(home);
  return (
    <RoadFrame
      looks={looks}
      lit={home.now?.state === "live"}
      scene={looks === "signpost" ? (road) => <AtSignpost road={road} /> : undefined}
      notes={notesRoom(
        said.map(({ text }) => text),
        width,
        fontScale,
      )}
      pull={home}
      bar={<HomeBar />}
    >
      {(road) => (
        <>
          <Gate {...{ road, ended, said, home }} />
          <MissingCard read={home} style={s.missing} />
          <PublicTonight home={home} />
          <Below home={home} />
        </>
      )}
    </RoadFrame>
  );
}

/**
 * Questify Home (FR-623, FR-832, FR-1838): the crossroads outside an event. The event a player is in is the gate that is
 * open and lit, the others stand further off, and without one the fennec shows the way in. Under it the blocks the platform
 * chose, in its order. Inside an event its own Home takes over (T-113).
 */
export function HomeScreen() {
  const { state } = usePlayer();
  // A page of its own for each person: nobody finds what the last one on this phone had on it.
  return <Home key={state.status} />;
}

const s = StyleSheet.create({
  said: { gap: 12, paddingBottom: 12 },
  missing: { marginTop: 18 },
});
