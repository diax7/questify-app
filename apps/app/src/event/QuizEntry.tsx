import { EXPEDITION as c, formatNumber, termFor } from "@questify/shared";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { randomUuid } from "#src/api/uuid.ts";
import { IDEA_ART } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Alarm, Button } from "#src/components/Controls.tsx";
import { InfoTip } from "#src/components/InfoTip.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { Note } from "#src/components/Note.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { TimeBar } from "#src/components/TimeBar.tsx";
import { quizPaid } from "#src/event/award.ts";
import { ChoiceList } from "#src/event/ChoiceList.tsx";
import type { EntryProps } from "#src/event/entry.ts";
import { useTerms } from "#src/event/EventContext.tsx";
import type { Refused } from "#src/event/outcome-text.ts";
import {
  REVEAL_WAIT_MS,
  announces,
  answerQuiz,
  fetchQuiz,
  quizAction,
  quizStage,
  secondsLeft,
  type PlayFailure,
  type QuizAnswered,
  type QuizQuestion,
  type QuizStep,
  type QuizView,
} from "#src/event/plays.ts";
import { QuestOutcome } from "#src/event/QuestOutcome.tsx";
import { paidExtrasOf } from "#src/event/quests-api.ts";
import {
  attemptAllowed,
  latest,
  revealText,
  startAction,
  type Served,
} from "#src/event/quiz-words.ts";
import { useSending } from "#src/event/sending.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import * as Haptics from "#src/platform/haptics.ts";
import { useRead } from "#src/questify/use-read.ts";

const { Success, Error: Wrong } = Haptics.NotificationFeedbackType;

/** Haptics never block the quiz: a phone without them simply stays still. */
const buzz = (type: Haptics.NotificationFeedbackType) =>
  void Haptics.notificationAsync(type).catch(() => undefined);

const servedNow = (quiz: QuizView): Served => ({ quiz, receivedAt: Date.now() });

/** The quiz as the server last said it is, and its moves. */
function useQuiz({ quest, onPaid, onRefused }: EntryProps) {
  const { busy, send } = useSending();
  const [moved, setMoved] = useState<Served | null>(null);
  const [refused, setRefused] = useState<Refused | null>(null);
  const read = useRead(async () => {
    const quiz = await fetchQuiz(api.session, quest.id);
    return quiz === undefined ? null : servedNow(quiz);
  }, [quest.id]);
  const served = latest(moved, read.data);

  // The answer to the last question may be lost on its way back, or its time run out: then the next read says that the
  // quiz is over, and how that question ended is shown before the seal like any other last answer.
  const running = useRef(false);
  const quiz = served?.quiz;
  useEffect(() => {
    if (quiz?.status === "open") running.current = true;
    if (quiz?.status !== "finished" || !running.current) return;
    running.current = false;
    const quizResult = { right: quiz.rightCount, total: quiz.total };
    onPaid(
      { ...paidExtrasOf({}), points: quiz.earned, quiz: quizResult },
      { hold: quiz.answered.length > 0 },
    );
  }, [quiz, onPaid]);

  const settle = (answer: QuizStep | PlayFailure | null) => {
    if (answer === null) return;
    if (answer.kind !== "quiz") {
      setRefused(answer);
      onRefused(answer);
      // A question that closed, or a quest that ended: the page shows what is true now. A lost answer goes out again.
      if (answer.kind !== "network") read.retry();
      return;
    }
    if (answer.result !== null) buzz(answer.result.right ? Success : Wrong);
    const paid = quizPaid(answer);
    if (paid !== null) {
      running.current = false;
      onPaid(paid, { hold: answer.result !== null });
    }
    setMoved(servedNow(answer.quiz));
  };
  return {
    read: { ...read, data: served },
    busy,
    refused,
    move: async (action: "start" | "next") => {
      setRefused(null);
      settle(await send(action, () => quizAction(api.session, quest.id, action, randomUuid)));
    },
    answer: async (questionId: string, choiceId: string) => {
      setRefused(null);
      settle(
        await send(`${questionId} ${choiceId}`, (key) =>
          answerQuiz(api.session, quest.id, { questionId, choiceId }, key),
        ),
      );
    },
  };
}

/** Seconds left on the server's clock; at 0 it waits out the grace, then the closed question is read. */
function useCountdown(question: QuizQuestion, { quiz, receivedAt }: Served, onClosed: () => void) {
  const { t } = useI18n();
  const { serverNow } = quiz;
  const { closesAt } = question;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);
  const left = secondsLeft(closesAt, { serverNow, receivedAt }, now);
  const close = useRef(onClosed);
  close.current = onClosed;
  useEffect(() => {
    if (left !== null && announces(left)) {
      AccessibilityInfo.announceForAccessibility(t("play.quiz.secondsLeft", { seconds: left }));
    }
    if (left !== 0) return undefined;
    const id = setTimeout(() => close.current(), REVEAL_WAIT_MS);
    return () => clearTimeout(id);
  }, [left, t]);
  return left;
}

/** The time a question has left. It turns red for the last five seconds. */
function Countdown({ left, endsAt, of }: Readonly<{ left: number; endsAt: number; of: number }>) {
  const { t } = useI18n();
  const late = left <= 5;
  return (
    <View style={s.countdown}>
      <TimeBar endsAt={endsAt} of={of} late={late} />
      <AppText variant="label" accessibilityLiveRegion="none" style={late && s.lateWords}>
        {left > 0 ? t("play.quiz.secondsLeft", { seconds: left }) : t("play.quiz.timeUp")}
      </AppText>
    </View>
  );
}

/** When a question closes, by the phone's own clock. */
const endOf = ({ closesAt }: QuizQuestion, { quiz, receivedAt }: Served): number =>
  receivedAt + Date.parse(closesAt ?? quiz.serverNow) - Date.parse(quiz.serverNow);

/** Which question of how many this is, one dot for each: right, wrong, this one, still to come. */
function Steps({ quiz, position }: Readonly<{ quiz: QuizView; position: number }>) {
  const { t, language } = useI18n();
  const label = t("play.quiz.position", {
    position: formatNumber(position, language),
    total: formatNumber(quiz.total, language),
  });
  const dots = Array.from({ length: quiz.total }, (_, at) => at + 1);
  return (
    <View style={s.steps}>
      <AppText variant="label" muted accessibilityRole="header">
        {label}
      </AppText>
      <View aria-hidden style={s.dots}>
        {dots.map((dot) => {
          const said = quiz.answered.find((answered) => answered.position === dot);
          return (
            <View
              key={dot}
              style={[
                s.dot,
                dot === position && s.here,
                said !== undefined && (said.right ? s.rightDot : s.wrongDot),
              ]}
            />
          );
        })}
      </View>
    </View>
  );
}

/** What the quiz is before it starts: how many questions, how long for each, and that there is one try. */
function Intro({
  quiz,
  open,
  busy,
  onStart,
}: Readonly<{ quiz: QuizView; open: boolean; busy: boolean; onStart: () => void }>) {
  const { t, language } = useI18n();
  const terms = useTerms();
  const questions = t("play.quiz.questions", { count: formatNumber(quiz.total, language) });
  const each = t("play.quiz.perRight", {
    currency: termFor(terms.currency, language, quiz.pointsEach),
    points: formatNumber(quiz.pointsEach, language),
  });
  return (
    <>
      <View style={s.rules}>
        <InfoTip info={t("play.quiz.oneTry")} subject={questions}>
          <Tag icon="help-circle-outline" label={questions} />
        </InfoTip>
        {quiz.timerSeconds === null ? null : (
          <Tag
            icon="timer-outline"
            label={t("play.quiz.timer", { seconds: formatNumber(quiz.timerSeconds, language) })}
          />
        )}
        {quiz.pointsEach > 0 ? <Tag icon="add-circle-outline" label={each} /> : null}
      </View>
      {open ? (
        <Button
          label={t(quiz.status === "none" ? "play.quiz.start" : "play.quiz.resume")}
          busy={busy}
          onPress={onStart}
        />
      ) : null}
    </>
  );
}

/** The served question with its clock and its choices; a tap on one is the answer. */
function Question({
  question,
  served,
  busy,
  taken,
  failed,
  onClosed,
  onAnswer,
}: Readonly<{
  question: QuizQuestion;
  served: Served;
  busy: boolean;
  /** The choice that is on its way, or whose answer was lost. */
  taken: string | null;
  failed: boolean;
  onClosed: () => void;
  onAnswer: (choiceId: string) => void;
}>) {
  const { t, language } = useI18n();
  const left = useCountdown(question, served, onClosed);
  const { quiz } = served;
  const over = left === 0;
  return (
    <>
      <Steps quiz={quiz} position={question.position} />
      {left === null || quiz.timerSeconds === null ? null : (
        <Countdown left={left} endsAt={endOf(question, served)} of={quiz.timerSeconds * 1000} />
      )}
      <AppText own variant="title" style={s.question}>
        {textIn(question.text, language)}
      </AppText>
      <ChoiceList
        choices={question.choices}
        chosen={taken === null ? [] : [taken]}
        disabled={busy || over}
        onChoose={onAnswer}
      />
      {over && failed ? (
        <>
          <Alarm text={t("join.network")} />
          <Button kind="quiet" label={t("common.retry")} onPress={onClosed} />
        </>
      ) : null}
    </>
  );
}

/** The question just answered or closed, with the right answer marked, and the way on. */
function Reveal({
  answered,
  quiz,
  busy,
  onNext,
}: Readonly<{ answered: QuizAnswered; quiz: QuizView; busy: boolean; onNext: () => void }>) {
  const { t, language } = useI18n();
  const { right, choiceId, rightChoiceId, position } = answered;
  return (
    <>
      <Steps quiz={quiz} position={position} />
      <AppText own variant="title" style={s.question}>
        {textIn(answered.text, language)}
      </AppText>
      <ChoiceList
        choices={answered.choices}
        chosen={choiceId === null ? [] : [choiceId]}
        marks={{ right: rightChoiceId, wrong: right ? null : choiceId }}
      />
      <AppText variant="label" accessibilityRole="alert" style={[s.said, !right && s.lateWords]}>
        {revealText(answered, t, language)}
      </AppText>
      <Button
        label={t(position < quiz.total ? "play.quiz.next" : "play.quiz.finish")}
        busy={busy}
        onPress={onNext}
      />
    </>
  );
}

/** A quiz that is over, on the page of its quest: how many were right, or that it did not count. */
function Over({ quiz }: Readonly<{ quiz: QuizView }>) {
  const { t, language } = useI18n();
  if (quiz.status === "void") return <Note art={IDEA_ART.shut} text={t("play.quiz.void")} />;
  return (
    <AppText variant="label" style={s.said}>
      {t("play.quiz.result", {
        right: formatNumber(quiz.rightCount, language),
        total: formatNumber(quiz.total, language),
      })}
    </AppText>
  );
}

type Moves = ReturnType<typeof useQuiz>;

/** The question now, with the choice that is on its way or whose answer was lost still marked. */
function Asked({
  question,
  served,
  moves,
}: Readonly<{ question: QuizQuestion; served: Served; moves: Moves }>) {
  const { busy, read, refused } = moves;
  const [taken, setTaken] = useState<string | null>(null);
  return (
    <Question
      question={question}
      served={served}
      busy={busy}
      taken={busy || refused?.kind === "network" ? taken : null}
      failed={read.failed}
      onClosed={read.retry}
      onAnswer={(choice) => {
        setTaken(choice);
        void moves.answer(question.id, choice);
      }}
    />
  );
}

/** The part of the quiz that has the page: its last answer is shown right or wrong before the seal takes the page. */
function useStage(quiz: QuizView, onPlay: EntryProps["onPlay"]) {
  const [ending] = useState(quiz.status !== "finished");
  const stage = quizStage(quiz);
  const last = quiz.answered.at(-1);
  const closing = ending && quiz.status === "finished" ? last : undefined;
  const plays = stage.kind === "question" || stage.kind === "reveal" || closing !== undefined;
  useEffect(() => {
    onPlay(plays);
  }, [plays, onPlay]);
  return { stage, closing };
}

/** What of the quiz has the page now. */
function Stage({
  entry,
  served,
  quiz: moves,
}: Readonly<{ entry: EntryProps; served: Served; quiz: Moves }>) {
  const { quest, onSeen, onPlay } = entry;
  const { quiz } = served;
  const { busy } = moves;
  const { stage, closing } = useStage(quiz, onPlay);
  if (closing !== undefined) {
    return <Reveal answered={closing} quiz={quiz} busy={busy} onNext={onSeen} />;
  }
  switch (stage.kind) {
    case "intro":
      return (
        <Intro
          quiz={quiz}
          open={attemptAllowed(quest.state, quiz.status)}
          busy={busy}
          onStart={() => void moves.move(startAction(quiz.status))}
        />
      );
    case "question":
      return (
        <Asked key={stage.question.id} question={stage.question} served={served} moves={moves} />
      );
    case "reveal":
      return (
        <Reveal
          answered={stage.answered}
          quiz={quiz}
          busy={busy}
          onNext={() => void moves.move("next")}
        />
      );
    case "result":
      return <Over quiz={quiz} />;
  }
}

/**
 * A quiz (FR-208 to FR-210): one question at a time from the server, one try, the right answer after it, a countdown on
 * the server's clock. It goes on where it stood when the page is opened again.
 */
export function QuizEntry(entry: EntryProps) {
  const quiz = useQuiz(entry);
  return (
    <Loaded read={quiz.read} size="section" rows={2}>
      {(served) => (
        <>
          <Stage entry={entry} served={served} quiz={quiz} />
          <QuestOutcome answer={quiz.refused} />
        </>
      )}
    </Loaded>
  );
}

const s = StyleSheet.create({
  rules: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  steps: { gap: 8 },
  dots: { flexDirection: "row", gap: 5 },
  dot: { flex: 1, height: 6, borderRadius: 3, backgroundColor: "#7A542026" },
  here: { backgroundColor: c.gold },
  rightDot: { backgroundColor: c.pine },
  wrongDot: { backgroundColor: c.error },
  countdown: { gap: 6 },
  lateWords: { color: c.error },
  question: { fontSize: 22, lineHeight: 34 },
  said: { fontSize: 17, lineHeight: 26, textAlign: "center" },
});
