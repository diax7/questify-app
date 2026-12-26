import {
  GAME_NAME_KEYS,
  catchV1,
  formatNumber,
  gameTarget,
  memoryMatchV1,
  slidePuzzleV1,
  tapRushV1,
  targetWords,
  type GameName,
  type MessageKey,
} from "@questify/shared";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { usePreventRemove } from "expo-router/react-navigation";
import { useState, type ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { api } from "#src/api/app-session.ts";
import { randomUuid } from "#src/api/uuid.ts";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART, questArt } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import { InfoTip } from "#src/components/InfoTip.tsx";
import { useNothingOver } from "#src/components/sheet-count.ts";
import { StateView } from "#src/components/StateView.tsx";
import { lastTry } from "#src/event/award.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import { EventPage } from "#src/event/EventScreen.tsx";
import { attemptsLine, overWords, type RoundOver } from "#src/event/game-words.ts";
import {
  issuedRounds,
  pendingResultOf,
  wasLast,
  windowOpen,
  type OpenRound,
} from "#src/event/games.ts";
import { LastTry } from "#src/event/LastTry.tsx";
import { NoRound } from "#src/event/NoRound.tsx";
import { finishedRounds } from "#src/event/my-rounds.ts";
import { useFinishedRound, useRoundEnd } from "#src/event/use-finished-rounds.ts";
import { useNewRound } from "#src/event/use-new-round.ts";
import { WaitingResult } from "#src/event/WaitingResult.tsx";
import { GameArtScope } from "#src/games/art.tsx";
import { CatchGame } from "#src/games/CatchGame.tsx";
import { MemoryGame } from "#src/games/MemoryGame.tsx";
import { BoardRoom, type Room } from "#src/games/room.tsx";
import { drawable, limitOf, type Finished } from "#src/games/round.ts";
import { SlideGame } from "#src/games/SlideGame.tsx";
import { TapRushGame } from "#src/games/TapRushGame.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { beat } from "#src/motion/timing.ts";
import { useAfter } from "#src/motion/use-after.ts";
import { showAlert } from "#src/platform/alert.ts";
import type { Taken } from "#src/seal/follow.ts";
import { SealPicture } from "#src/seal/SealPicture.tsx";
import { SealStage } from "#src/seal/SealStage.tsx";
import { useAward } from "#src/seal/use-award.ts";
import { useWaysToTrail } from "#src/seal/use-ways-to-trail.ts";

/** The board of a round, drawn by its own engine from the numbers that were frozen with it. */
function Board({
  round,
  room,
  onFinish,
}: Readonly<{ round: OpenRound; room: Room; onFinish: (done: Finished) => void }>) {
  const { seed, params, deadlineAt, offsetMs } = round;
  const shared = { seed, room, onFinish };
  switch (round.game) {
    case "memory_match":
      return <MemoryGame {...shared} params={memoryMatchV1.params.parse(params)} />;
    case "slide_puzzle":
      return <SlideGame {...shared} params={slidePuzzleV1.params.parse(params)} />;
    case "catch":
      return (
        <CatchGame
          {...shared}
          params={catchV1.params.parse(params)}
          deadlineAt={deadlineAt}
          offsetMs={offsetMs}
        />
      );
    case "tap_rush":
      return (
        <TapRushGame
          {...shared}
          params={tapRushV1.params.parse(params)}
          deadlineAt={deadlineAt}
          offsetMs={offsetMs}
        />
      );
  }
}

/** How each game is played, in one line; the quick ones need a sharp eye and hand as well. */
const HOW_TO: Readonly<Record<GameName, readonly MessageKey[]>> = {
  memory_match: ["play.game.howTo.memoryMatch"],
  slide_puzzle: ["play.game.howTo.slidePuzzle"],
  catch: ["play.game.howTo.catch", "play.game.quickNote"],
  tap_rush: ["play.game.howTo.tapRush", "play.game.quickNote"],
};

/** What these two ask names the time already. */
const TIMED: ReadonlySet<GameName> = new Set(["slide_puzzle", "tap_rush"]);

/** What the level asks and how long there is for it; how the game goes is behind the button beside it. */
function Intro({ round }: Readonly<{ round: OpenRound }>) {
  const { t, language } = useI18n();
  const { height } = useWindowDimensions();
  const seconds = formatNumber(limitOf(round), language);
  return (
    <View style={s.middle}>
      <Enter style={s.centre}>
        <Art name={questArt("game").scene} size={Math.min(240, height * 0.32)} />
      </Enter>
      <View style={s.centre}>
        <InfoTip
          info={HOW_TO[round.game].map((key) => t(key)).join(" ")}
          subject={t(GAME_NAME_KEYS[round.game])}
        >
          <AppText variant="title" style={s.words}>
            {targetWords(t, gameTarget(round.game, round.params), language)}
          </AppText>
        </InfoTip>
      </View>
      {TIMED.has(round.game) ? null : (
        <AppText muted style={s.words}>
          {t("play.game.timeLimit", { seconds })}
        </AppText>
      )}
    </View>
  );
}

/** Leaving in the middle of a round asks first, whichever way it is done: the round has used its attempt. */
function useAskToLeave(playing: boolean): void {
  const { t } = useI18n();
  const navigation = useNavigation();
  usePreventRemove(playing, ({ data }) =>
    showAlert(t("play.game.leaveTitle"), t("play.game.leaveBody"), [
      { text: t("play.game.keepPlaying"), style: "cancel" },
      {
        text: t("play.game.leave"),
        style: "destructive",
        onPress: () => navigation.dispatch(data.action),
      },
    ]),
  );
}

/** A round that paid nothing while there is another try: what was reached beside what was asked, and that try. */
function Lost({ round, end }: Readonly<{ round: OpenRound; end: RoundOver }>) {
  const { t, language } = useI18n();
  const { eventId } = useEvent();
  const { questId, sheet } = round;
  const { attempts } = sheet;
  const { title, line } = overWords(t, end, language);
  const tries =
    end.kind === "short"
      ? attemptsLine(t, { attempts, attemptsLeft: end.attemptsLeft }, language)
      : undefined;
  const { back } = useWaysToTrail(eventId);
  const { busy, none, start } = useNewRound(questId, (roundId) => router.setParams({ roundId }));
  const leave = { label: t("moment.backToTrail"), onPress: back };
  const again = { label: t("moment.playAgain"), busy, onPress: () => void start(sheet) };
  return (
    <View style={s.lost}>
      <StateView
        pose="coffee"
        title={title}
        fact={[line, tries].filter((part) => part !== undefined).join("\n") || undefined}
        alert
        {...(end.kind === "done" ? { action: leave } : { action: again, second: leave })}
      />
      {none === null ? null : <NoRound why={none} alert />}
    </View>
  );
}

/** Where a round stands: before its start, on the board, over, or too late to be played at all. */
type Stage = "intro" | "play" | "over" | "late";

function useGame(round: OpenRound) {
  const { eventId } = useEvent();
  const [stage, setStage] = useState<Stage>("intro");
  const [end, setEnd] = useState<RoundOver | null>(null);
  const { taken, settling, picture, take } = useAward(eventId, "game");
  const { questId } = round;
  useAskToLeave(stage === "play");
  const lose = async (how: RoundOver) => {
    if (await wasLast(api.session, questId, how)) take({ questId, answer: lastTry(how) });
    setEnd(how);
  };
  useRoundEnd(questId, (answer) => {
    if (answer.kind === "passed") take({ questId, answer });
    else void lose(answer);
  });
  // The board stays for a moment after the last move, so its end is seen.
  const seen = useAfter(stage === "over", beat.reveal);
  return {
    stage,
    end,
    taken,
    settling,
    picture,
    left: seen || stage === "late",
    start: () => {
      issuedRounds.delete(round.roundId);
      // Somebody who comes back to it much later would play for a result that no longer counts.
      if (windowOpen(round, Date.now() + limitOf(round) * 1000)) {
        setStage("play");
        return;
      }
      setStage("late");
      void lose({ kind: "expired" });
    },
    finish: (done: Finished) => {
      setStage("over");
      finishedRounds.keep(pendingResultOf(round, done, eventId, randomUuid()));
    },
  };
}

function Frame({
  round,
  footer,
  scroll = false,
  children,
}: Readonly<{ round: OpenRound; footer?: ReactNode; scroll?: boolean; children: ReactNode }>) {
  const { t } = useI18n();
  return (
    <EventPage title={t(GAME_NAME_KEYS[round.game])} scroll={scroll} footer={footer}>
      {children}
    </EventPage>
  );
}

/**
 * What a round came to. A paid one ends in its seal like every other quest, on the page that waited for it while the
 * result was on its way; the last try leads on from there too, whatever it came to. One that did not pay stays with
 * another try, and one that cannot be counted yet says so.
 */
function Played({
  round,
  late,
  end,
  taken,
  settling,
}: Readonly<{
  round: OpenRound;
  /** It was never played, so there is no result on its way. */
  late: boolean;
  end: RoundOver | null;
  taken: Taken | null;
  settling: boolean;
}>) {
  const { t } = useI18n();
  const { eventId } = useEvent();
  const waiting = useFinishedRound(round.questId);
  const out = useWaysToTrail(eventId, taken !== null);
  if (end !== null && taken === null && !settling)
    return (
      <Frame round={round} scroll>
        <Lost round={round} end={end} />
      </Frame>
    );
  if (waiting !== undefined && waiting.held !== null)
    return (
      <Frame round={round} scroll>
        <View style={s.middle}>
          <WaitingResult round={waiting} />
        </View>
      </Frame>
    );
  return (
    <SealStage
      eventId={eventId}
      taken={taken}
      type="game"
      checking={t(late ? "common.loading" : "play.game.sending")}
      out={out}
    >
      {end === null ? undefined : <LastTry end={end} />}
    </SealStage>
  );
}

/** One round (FR-1805, FR-1809): what it asks, the board the server's round is drawn as, and what it came to. */
function Game({ round }: Readonly<{ round: OpenRound }>) {
  const { t } = useI18n();
  const { eventId } = useEvent();
  const { stage, picture, left, start, finish, ...over } = useGame(round);
  const page =
    stage === "intro" ? (
      <Frame round={round} scroll footer={<Button label={t("play.game.start")} onPress={start} />}>
        <Intro round={round} />
      </Frame>
    ) : (
      <Frame round={round}>
        <GameArtScope eventId={eventId} images={round.sheet.images}>
          <BoardRoom>{(room) => <Board round={round} room={room} onFinish={finish} />}</BoardRoom>
        </GameArtScope>
      </Frame>
    );
  return (
    <>
      <SealPicture {...picture} />
      {left ? <Played round={round} late={stage === "late"} {...over} /> : page}
    </>
  );
}

/** A round that is gone, because the app was closed meanwhile, or that needs a newer app. */
function Unavailable({ missing }: Readonly<{ missing: boolean }>) {
  const { t } = useI18n();
  const { eventId } = useEvent();
  const { back } = useWaysToTrail(eventId);
  return (
    <EventPage>
      <StateView
        {...(missing ? ({ pose: "lost" } as const) : { art: IDEA_ART.device })}
        title={t(missing ? "play.game.missing" : "play.game.update")}
        action={{ label: t("moment.backToTrail"), onPress: back }}
        alert
      />
    </EventPage>
  );
}

function Round({ roundId }: Readonly<{ roundId: string }>) {
  const [round] = useState(() => issuedRounds.get(roundId));
  return round !== undefined && drawable(round.game, round.engineVersion) ? (
    <Game round={round} />
  ) : (
    <Unavailable missing={round === undefined} />
  );
}

/** A mini-game on a page of its own (T-305). Another try is another round on the same page. */
export default function GameScreen() {
  const { roundId } = useLocalSearchParams<{ roundId: string }>();
  useNothingOver();
  return <Round key={roundId} roundId={roundId} />;
}

const s = StyleSheet.create({
  lost: { flexGrow: 1, gap: 14 },
  middle: { flexGrow: 1, justifyContent: "center", gap: 18 },
  centre: { alignItems: "center" },
  words: { textAlign: "center" },
});
