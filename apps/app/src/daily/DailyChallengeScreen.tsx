import type { DailyChallenge, LocalizedText } from "@questify/shared";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { IDEA_ART } from "#src/art/meaning.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { Alarm, Button } from "#src/components/Controls.tsx";
import { Note } from "#src/components/Note.tsx";
import { useBring } from "#src/components/PageBody.tsx";
import { OnTone } from "#src/components/Tone.tsx";
import type { MoveNotice } from "#src/daily/daily-flow.ts";
import { nextQuestion } from "#src/daily/daily-state.ts";
import { noticeText, wayOn, type WayOn } from "#src/daily/daily-lines.ts";
import { DailyResult } from "#src/daily/DailyResult.tsx";
import { GamePage, NoGame } from "#src/daily/GamePage.tsx";
import { Lanterns, type Flame } from "#src/daily/Lanterns.tsx";
import { useAnswering, type Answering, type Question } from "#src/daily/use-answering.ts";
import { useEnding, useOwnDaily, type DailyRead, type Ending } from "#src/daily/use-daily.ts";
import { ChoiceList } from "#src/event/ChoiceList.tsx";
import { usePause } from "#src/home/use-home-config.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import type { Translate } from "#src/i18n/words.ts";
import { Enter } from "#src/motion/Enter.tsx";
import { Nudge } from "#src/motion/Nudge.tsx";
import { Bone, Loading } from "#src/motion/Skeleton.tsx";
import { beat } from "#src/motion/timing.ts";
import { useByHand } from "#src/onboarding/use-by-hand.ts";
import * as Haptics from "#src/platform/haptics.ts";
import { lookAt } from "#src/platform/look-at.ts";
import { sounds } from "#src/platform/sound.ts";
import { ProfileGate } from "#src/questify/ProfileGate.tsx";
import { useAloud } from "#src/souk/aloud.ts";

/** How long an answer is looked at: a right one is seen at a glance, the right one instead of ours is read. */
const LOOK = { right: beat.count * 2, wrong: beat.story } as const;

const ALL_WAIT: readonly Flame[] = ["waits", "waits", "waits"];

const flameOf = ({ answered }: Question): Flame =>
  answered === null ? "waits" : answered.correct ? "lit" : "dark";

/** What the server said about an answer: heard and felt as well, and read aloud. */
function useVerdict(correct: boolean | undefined) {
  const { t } = useI18n();
  useEffect(() => {
    if (correct === undefined) return;
    sounds.cue(correct ? "light" : "turn");
    const { Success, Warning } = Haptics.NotificationFeedbackType;
    void Haptics.notificationAsync(correct ? Success : Warning).catch(() => undefined);
  }, [correct]);
  const words =
    correct === undefined
      ? null
      : t(correct ? "daily.challenge.answerRight" : "daily.challenge.answerWrong");
  useAloud(words);
  return words;
}

type Answered = Question["answered"];

/** The choices as the shared list draws them: which is taken, and once the answer is known which was right. */
function choicesOf({ options, answered }: Question, sent: number | null) {
  const taken = answered?.choice ?? sent;
  return {
    choices: options.map((text, index) => ({ id: String(index + 1), text })),
    chosen: taken === null ? [] : [String(taken)],
    ...(answered === null
      ? {}
      : {
          marks: {
            right: String(answered.right),
            wrong: answered.correct ? null : String(answered.choice),
          },
        }),
  };
}

/** A long question may stand higher than a small phone: once its answer is known, every choice comes into view. */
function useInView(known: boolean) {
  const bring = useBring();
  const part = useRef<View>(null);
  useEffect(() => {
    if (known) bring(part.current, "whole");
  }, [known, bring]);
  return part;
}

/** A screen reader goes to a question that has taken the place of another one. */
function useHead(came: boolean) {
  const head = useRef<View>(null);
  useEffect(() => {
    if (!came) return;
    const timer = setTimeout(() => lookAt(head.current), beat.wait);
    return () => clearTimeout(timer);
  }, [came]);
  return head;
}

/** One question. A tap settles it; then the right choice is marked, and ours when it was another. */
function QuestionCard({
  question,
  came,
  answering: { sent, choose },
}: Readonly<{ question: Question; came: boolean; answering: Answering }>) {
  const { language } = useI18n();
  const verdict = useVerdict(question.answered?.correct);
  const answers = useInView(question.answered !== null);
  const head = useHead(came);
  const prompt = question.prompt[language];
  return (
    <Enter rise={26} style={s.wide}>
      <OnTone tone="paper">
        <Card style={s.card}>
          <View
            ref={head}
            accessible
            accessibilityRole="header"
            accessibilityLabel={prompt}
            tabIndex={-1}
          >
            <AppText variant="title" style={s.prompt}>
              {prompt}
            </AppText>
          </View>
          <View ref={answers} collapsable={false}>
            <View accessibilityLiveRegion="polite" style={s.verdict}>
              {verdict === null ? null : (
                <AppText variant="label" style={s.said}>
                  {verdict}
                </AppText>
              )}
            </View>
            <ChoiceList
              label={prompt}
              {...choicesOf(question, sent)}
              disabled={sent !== null}
              onChoose={(id) => void choose(question, Number(id))}
            />
          </View>
        </Card>
      </OnTone>
    </Enter>
  );
}

/** Over the question: why an answer was not taken, and while play is paused, why none can be. */
function Refusal({
  notice,
  pause,
}: Readonly<{ notice: MoveNotice | null; pause: LocalizedText | null }>) {
  const { t, language } = useI18n();
  const paused = pause?.[language] ?? null;
  const refused = notice === null ? null : noticeText(notice, language, t);
  useAloud(paused);
  useAloud(refused);
  useEffect(() => {
    if (refused === null) return;
    sounds.cue("warn");
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
  }, [refused]);
  const text = refused ?? paused;
  if (text === null) return null;
  return (
    <Nudge cue={refused !== null}>
      {typeof notice === "string" ? (
        <Alarm text={text} />
      ) : (
        <Note art={IDEA_ART.time} text={text} alert />
      )}
    </Nudge>
  );
}

/** Goes on by itself once the answer has been looked at. Where nothing may do so, a button goes on: true then. */
function useGoesOn(looked: Answered, next: () => void): boolean {
  const byHand = useByHand();
  const correct = looked?.correct;
  useEffect(() => {
    if (correct === undefined || byHand) return;
    const timer = setTimeout(next, correct ? LOOK.right : LOOK.wrong);
    return () => clearTimeout(timer);
  }, [correct, byHand, next]);
  return correct !== undefined && byHand;
}

type Seen = Readonly<{
  challenge: DailyChallenge;
  /** The question on the page: the open one, or the one whose answer is being looked at. None at the end. */
  shown: Question | undefined;
}>;

/** What stands on the page, and whether it took the place of another question there. */
function useShown(challenge: DailyChallenge, pending: number | null) {
  const looked = challenge.questions.find(({ position }) => position === pending);
  const shown = looked ?? nextQuestion(challenge);
  const [opened] = useState(shown?.id);
  return { looked: looked?.answered ?? null, shown, came: shown?.id !== opened };
}

const scoreOf = ({ questions, finished }: DailyChallenge, t: Translate) =>
  t("daily.challenge.resultScore", { correct: finished?.correct ?? 0, total: questions.length });

/** The three lanterns in the sky, and who presents the challenge: a disclosed name only, no link and no logo (ADR-311). */
function Above({ challenge, shown }: Seen) {
  const { t, language } = useI18n();
  const { questions, sponsor } = challenge;
  return (
    <View style={s.sky}>
      <Lanterns
        flames={questions.map(flameOf)}
        now={shown === undefined ? null : questions.indexOf(shown)}
        over={shown === undefined}
        label={
          shown === undefined
            ? scoreOf(challenge, t)
            : t("daily.challenge.question", { position: shown.position, total: questions.length })
        }
      />
      {sponsor === null ? null : (
        <View style={s.sign}>
          <AppText style={s.sponsor}>{t("daily.sponsor", { name: sponsor[language] })}</AppText>
        </View>
      )}
    </View>
  );
}

/** The score and the way on. On a tall phone they stand further up, nearer to the lanterns they belong to. */
function End({
  challenge,
  ...end
}: Readonly<{ challenge: DailyChallenge; on: WayOn; ending: Ending }>) {
  const { t } = useI18n();
  const tall = useWindowDimensions().height >= 740;
  const { finished, period } = challenge;
  return finished === null ? null : (
    <View style={tall && s.up}>
      <DailyResult
        kind="challenge"
        title={scoreOf(challenge, t)}
        xp={finished.xp}
        endsOn={period.endsOn}
        {...end}
      />
    </View>
  );
}

function ChallengePlay({
  read,
  challenge,
}: Readonly<{ read: DailyRead; challenge: DailyChallenge }>) {
  const { t } = useI18n();
  const pause = usePause();
  const answering = useAnswering(read, challenge);
  const { pending, notice, next } = answering;
  const { looked, shown, came } = useShown(challenge, pending);
  const last = challenge.finished !== null;
  const byHand = useGoesOn(looked, next);
  const ending = useEnding(challenge.period.startsOn, last, answering.levelUp);
  const on = t(last ? "daily.seeResult" : "daily.challenge.nextQuestion");
  return (
    <GamePage
      kind="challenge"
      period={challenge.period}
      scroll
      pull={read}
      footer={byHand ? <Button label={on} onPress={next} /> : undefined}
    >
      <Above challenge={challenge} shown={shown} />
      <Refusal notice={notice} pause={last ? null : pause} />
      {shown === undefined ? (
        <End {...{ challenge, ending }} on={wayOn("challenge", read.daily, t)} />
      ) : (
        <QuestionCard key={shown.id} question={shown} came={came} answering={answering} />
      )}
    </GamePage>
  );
}

/** The challenge while it is on its way: its three lanterns, still dark, over a card without words. */
function ChallengeOutline() {
  const { t } = useI18n();
  return (
    <>
      <View style={s.sky}>
        <Lanterns flames={ALL_WAIT} now={null} label={t("common.loading")} />
      </View>
      <Loading>
        <OnTone tone="paper">
          <Card style={[s.wide, s.card, s.bones]}>
            <Bone height={32} width="80%" radius={10} />
            {ALL_WAIT.map((_, index) => (
              <Bone key={index} height={56} radius={16} />
            ))}
          </Card>
        </OnTone>
      </Loading>
    </>
  );
}

function Challenge() {
  const read = useOwnDaily();
  const challenge = read.daily?.challenge ?? null;
  if (challenge !== null) return <ChallengePlay read={read} challenge={challenge} />;
  return (
    <GamePage kind="challenge" scroll pull={read}>
      <NoGame kind="challenge" read={read} outline={<ChallengeOutline />} />
    </GamePage>
  );
}

/**
 * The daily challenge (T-406b, FR-730): three questions one at a time, each answer final. Three lanterns hang over them,
 * and a right answer lights its own. The end gives the XP and says when the next challenge opens (ADR-300).
 */
export function DailyChallengeScreen() {
  const { state } = usePlayer();
  const me = state.status === "signed_in" ? state.me : undefined;
  return me === undefined ? (
    <GamePage kind="challenge" scroll>
      <ProfileGate outline={<ChallengeOutline />} />
    </GamePage>
  ) : (
    <Challenge key={me.id} />
  );
}

const s = StyleSheet.create({
  wide: { alignSelf: "center", width: "100%", maxWidth: 520 },
  card: { padding: 18, borderRadius: 24, boxShadow: "0 12px 28px #00000059" },
  bones: { gap: 16 },
  up: { paddingBottom: 48 },
  prompt: { fontSize: 21, lineHeight: 32 },
  // Its place is kept, so the choices stand still when the verdict comes.
  verdict: { minHeight: 22, marginBottom: 6 },
  said: { fontSize: 15, lineHeight: 22 },
  // The sky takes the height the card leaves, so the choices lie where a thumb is.
  sky: { flexGrow: 1, gap: 6, paddingTop: 10 },
  // Dark behind the words, which may lie over the painted palms.
  sign: {
    alignSelf: "center",
    maxWidth: "100%",
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: "#0B1A12D9",
  },
  sponsor: { textAlign: "center", fontSize: 14, lineHeight: 21 },
});
