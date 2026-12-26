import { DEFAULT_TERMS, EXPEDITION as c } from "@questify/shared";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";
import { Animated, Keyboard, StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { Moment } from "#src/components/Moment.tsx";
import { knownIcon } from "#src/event/amount.ts";
import type { Award } from "#src/event/award.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import { useQuestList } from "#src/event/quest-list.ts";
import { statusOf } from "#src/event/results-soon.ts";
import type { Way } from "#src/event/moment.ts";
import { QuestRating } from "#src/event/QuestRating.tsx";
import { useClock } from "#src/event/use-clock.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { Confetti } from "#src/motion/Confetti.tsx";
import { EndsOnTap } from "#src/motion/EndsOnTap.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { beat, nativeDriver } from "#src/motion/timing.ts";
import { useAfter } from "#src/motion/use-after.ts";
import { usePresence } from "#src/motion/use-presence.ts";
import { lookAt } from "#src/platform/look-at.ts";
import { sounds } from "#src/platform/sound.ts";
import { BigAmount } from "#src/seal/BigAmount.tsx";
import { BigBeat, type BeatProps } from "#src/seal/BigBeat.tsx";
import { bigMoment, leadsTo, type Taken } from "#src/seal/follow.ts";
import {
  besideOf,
  headingOf,
  itemRow,
  linesOf,
  rowsOf,
  spokenOf,
  type SealRow,
  type Speech,
} from "#src/seal/seal-words.ts";
import { SealBar } from "#src/seal/SealBar.tsx";
import { sealKind } from "#src/seal/kind.ts";
import { SealFace } from "#src/seal/SealFace.tsx";
import { SealFoot, usePlaceToGo, type WaysOut } from "#src/seal/SealFoot.tsx";
import { useSealSize, useSealTop } from "#src/seal/SealPicture.tsx";
import { TurnContext } from "#src/seal/turn.ts";
import { usePayment, type Payment, type Purse } from "#src/seal/use-payment.ts";
import { useFirstPurse, usePurseSteps } from "#src/seal/use-purse-steps.ts";
import { WinRows } from "#src/seal/Wins.tsx";

type StageProps = Readonly<{
  eventId: string;
  /** Null while a scan or a finished game is being checked, on a page that is there for nothing else. */
  taken: Taken | null;
  /** The kind of quest as far as the phone knows it, for the outline that waits for its seal. */
  type?: string | undefined;
  /** What is said meanwhile; without it that the code was read. */
  checking?: string | undefined;
  out: WaysOut;
  /**
   * What belongs under the wins, such as what everybody voted. A game that nobody won has neither seal nor wins, so this
   * stands in their place.
   */
  children?: ReactNode;
}>;

/** What the words of a seal need; another event's quest is said in Questify's own words. */
function useSpeech(award: Award | null): Speech {
  const { t, language } = useI18n();
  const { eventId, events, terms, featureOn } = useEvent();
  // The list of quests is read again after every payment, the player's events only when they come back to the app.
  const said = [useQuestList(eventId)?.event, events?.find(({ id }) => id === eventId)];
  const status = statusOf(said, useClock());
  return {
    t,
    language,
    terms: award?.paidIn === "elsewhere" ? DEFAULT_TERMS : terms,
    // What is still counted after the end names no place: the results do (ADR-906).
    ranked: featureOn("ranking") && status !== "over",
  };
}

/** Whether the player has chosen a way out: the seal still plays on while its sheet falls, but nobody hears it. */
type Gone = Readonly<RefObject<boolean>>;

/** The coins are heard as they drop into the purse. */
function useCoinSound({ dropped }: Payment, gone: Gone): void {
  useEffect(() => {
    if (dropped && !gone.current) sounds.cue("coins");
  }, [dropped, gone]);
}

/** What a festive event adds to a win: confetti over the seal and, a moment later, the fennec beside the purse. */
function useCheers(won: boolean): Readonly<{ confetti: boolean; cheers: boolean }> {
  const confetti = useEvent().layout.looks.celebration === "festive" && won;
  return { confetti, cheers: useAfter(confetti, beat.arrive) };
}

/** Its points or the words in their place, and under them which quest it was. A screen reader hears one sentence. */
function SealWords({
  award,
  speech,
  shown,
  amount,
}: Readonly<{ award: Award; speech: Speech; shown: number; amount: Ref<View> }>) {
  const box = useRef<View>(null);
  useEffect(() => {
    const timer = setTimeout(() => lookAt(box.current), beat.wait);
    return () => clearTimeout(timer);
  }, []);
  const heading = headingOf(award, speech);
  const { terms } = speech;
  return (
    <View
      ref={box}
      accessible
      accessibilityRole="header"
      accessibilityLabel={spokenOf(award, speech)}
      tabIndex={-1}
      style={s.words}
    >
      {heading.kind === "points" ? (
        <BigAmount points={shown} coin={knownIcon(terms.currency.icon)} ref={amount} />
      ) : (
        <AppText variant="title" style={s.large}>
          {heading.text}
        </AppText>
      )}
      {besideOf(award, speech).map((line) => (
        <AppText key={line} variant="label" style={s.sum}>
          {line}
        </AppText>
      ))}
      {linesOf(award, speech).map((line) => (
        <AppText key={line} variant="label" muted numberOfLines={2} style={s.line}>
          {line}
        </AppText>
      ))}
    </View>
  );
}

const Checking = ({ says }: Readonly<{ says: string | undefined }>) => {
  const { t } = useI18n();
  return (
    <AppText variant="title" accessibilityLiveRegion="polite" style={s.large}>
      {says ?? t("scanner.checking")}
    </AppText>
  );
};

/** When each part of the first beat has its turn. */
function useFirstBeat(eventId: string, award: Award | null, gone: Gone) {
  const [hit, setHit] = useState(false);
  const won = award?.mode === "won";
  const landed = hit || (award !== null && !won);
  const purse = useFirstPurse(eventId, award);
  const pay = usePayment(landed, won ? award.points : 0, purse);
  useCoinSound(pay, gone);
  return {
    landed,
    land: () => setHit(true),
    pay,
    /** The amount counts up in its own place when no purse takes it. */
    counts: purse === null || purse.after === purse.before,
    ...useCheers(won && landed),
  };
}

/** The words and wins of an award, each when it is their turn, and last what the player thought of it. */
function Story({
  taken: { award, questId },
  speech,
  rows,
  landed,
  counts,
  pay,
  children,
}: Readonly<{
  taken: Taken;
  speech: Speech;
  rows: readonly SealRow[];
  landed: boolean;
  counts: boolean;
  pay: Payment;
  children: ReactNode;
}>) {
  const done = award.mode === "waiting" ? 0 : 1;
  const { arrived } = pay;
  if (award.mode === "spent") return children;
  return (
    <>
      <Enter when={landed} rise={0} from={0.9}>
        <SealWords
          award={award}
          speech={speech}
          shown={counts && !landed ? 0 : award.points}
          amount={pay.from}
        />
      </Enter>
      <WinRows rows={rows} when={arrived} />
      {children === undefined ? null : (
        <Enter when={arrived} index={rows.length}>
          <TurnContext.Provider value={arrived}>{children}</TurnContext.Provider>
        </Enter>
      )}
      <QuestRating quest={{ id: questId, done }} when={arrived} />
    </>
  );
}

const waitingPoints = (award: Award | null): number =>
  award?.mode === "waiting" ? award.points : 0;

const typeOf = (award: Award | null, known: string | undefined): string =>
  sealKind(award?.quest, known) ?? "";

/** A game whose last try was used without a win. */
const isLost = (taken: Taken | null): boolean => taken?.award.mode === "spent";

function FirstBeat({
  eventId,
  taken,
  type,
  checking,
  gone,
  onMain,
  onBack,
  children,
}: Omit<StageProps, "out"> & Readonly<{ gone: Gone; onMain: () => void; onBack: () => void }>) {
  const [checked] = useState(taken === null);
  const award = taken === null ? null : taken.award;
  const speech = useSpeech(award);
  const rows = award === null ? [] : rowsOf(award, speech);
  const size = useSealSize(rows.length);
  const from = useSealTop(rows.length);
  const { landed, land, pay, counts, confetti, cheers } = useFirstBeat(eventId, award, gone);
  return (
    <View ref={pay.field} style={s.fill}>
      <Moment
        tone="paper"
        onBack={onBack}
        from={from}
        bar={
          <SealBar
            balance={pay.shown}
            purse={pay.to}
            jumps={pay.dropped}
            waiting={waitingPoints(award)}
            cheers={cheers}
          />
        }
        footer={
          <SealFoot taken={taken} place={usePlaceToGo(eventId)} onMain={onMain} onBack={onBack} />
        }
      >
        <View style={s.above} />
        {isLost(taken) ? null : (
          <SealFace
            type={typeOf(award, type)}
            size={size}
            mode={award === null ? "checking" : award.mode}
            checked={checked}
            landed={landed}
            onLand={land}
          />
        )}
        {taken === null ? (
          <Checking says={checking} />
        ) : (
          <Story
            taken={taken}
            speech={speech}
            rows={rows}
            landed={landed}
            counts={counts}
            pay={pay}
          >
            {children}
          </Story>
        )}
        <View style={s.below} />
      </Moment>
      {pay.coins}
      <Confetti cue={confetti ? "seal" : undefined} />
    </View>
  );
}

/** What the second beat says: the end of the event with the stage's name under it, or the stage that is done. */
function bigWords(
  { stage, last }: Award,
  { t, language }: Pick<Speech, "t" | "language">,
): Pick<BeatProps, "scene" | "title" | "note"> {
  const name = stage === null ? undefined : textIn(stage.name, language);
  return last || name === undefined
    ? { scene: "event", title: t("town.allDone"), note: name }
    : { scene: "stage", title: name, note: t("town.stageDone") };
}

/** The purse of the second beat, which only the bonus of the stage still goes into. */
function useBonusPurse(eventId: string, award: Award): Purse | null {
  const steps = usePurseSteps(eventId, award);
  return steps === null ? null : { before: steps.sealed, after: steps.after };
}

/** The finished stage, or the end of the event, with the bonus and the item that came with it. */
function SecondBeat({
  eventId,
  taken,
  onMain,
  onBack,
}: Readonly<{ eventId: string; taken: Taken; onMain: () => void; onBack: () => void }>) {
  const { award } = taken;
  const speech = useSpeech(award);
  const purse = useBonusPurse(eventId, award);
  const item = award.stage?.item ?? null;
  return (
    <BigBeat
      {...bigWords(award, speech)}
      points={award.stage?.points ?? 0}
      terms={speech.terms}
      purse={purse}
      onBack={onBack}
      footer={
        <SealFoot
          taken={taken}
          last
          place={usePlaceToGo(eventId)}
          onMain={onMain}
          onBack={onBack}
        />
      }
    >
      {item === null ? undefined : <WinRows rows={[itemRow(item, speech)]} when />}
    </BigBeat>
  );
}

/** The ways out, each of which first notes that the player has gone. */
function useLeaving(out: WaysOut): Readonly<{ gone: Gone; ways: WaysOut }> {
  const gone = useRef(false);
  const ways = useMemo<WaysOut>(() => {
    const leave = (go: () => void) => {
      gone.current = true;
      go();
    };
    return {
      next: (questId) => leave(() => out.next(questId)),
      way: (way) => leave(() => out.way(way)),
      back: () => leave(out.back),
    };
  }, [out]);
  return { gone, ways };
}

/** Whether a big moment comes after this seal. */
const hasMore = (taken: Taken | null): boolean => taken !== null && bigMoment(taken.award) !== null;

/** Goes where the main button leads once everything has been shown. */
function goOn(taken: Taken | null, place: Way, ways: WaysOut): void {
  const ahead = taken === null ? null : leadsTo(taken);
  if (ahead?.kind === "quest") ways.next(ahead.quest.id);
  else if (ahead?.kind === "nothing") ways.way(place);
  else ways.back();
}

/**
 * The one ending of every quest, whatever its kind (ADR-845): its seal falls onto the page, the points fly to the purse
 * and every other win has a row of its own. A finished stage, or the last quest of the event, then has the whole screen
 * for a moment. It takes the place of what was on the screen, so a sheet never lies over a sheet; and it only shows what
 * the server confirmed, so a player who leaves early loses nothing. A game that nobody won has no seal: it says what was
 * reached and leads on the same way; where nobody can say that, only the big moment it led to is shown.
 */
export function SealStage({ out, ...stage }: StageProps) {
  const { eventId, taken } = stage;
  const { gone, ways } = useLeaving(out);
  const place = usePlaceToGo(eventId);
  const [turned, setTurned] = useState(false);
  const silent = isLost(taken) && stage.children === undefined;
  const big = turned || silent;
  const night = usePresence(big, { rise: beat.reveal, native: nativeDriver });
  const covered = useAfter(big, beat.reveal);
  useEffect(() => Keyboard.dismiss(), []);
  const go = () => goOn(taken, place, ways);
  return (
    <View style={s.fill}>
      {covered || silent ? null : (
        <EndsOnTap active={taken !== null}>
          <FirstBeat
            {...stage}
            gone={gone}
            onMain={hasMore(taken) ? () => setTurned(true) : go}
            onBack={ways.back}
          />
        </EndsOnTap>
      )}
      {big && taken !== null ? (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: night.value }]}>
          <SecondBeat eventId={eventId} taken={taken} onMain={go} onBack={ways.back} />
        </Animated.View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  above: { flexGrow: 1 },
  below: { flexGrow: 1.6 },
  words: { alignItems: "center", gap: 4 },
  sum: { fontSize: 14, lineHeight: 21, color: c.brassInk },
  large: { fontSize: 26, lineHeight: 38, minHeight: 54, textAlign: "center" },
  line: { fontSize: 16, lineHeight: 24, textAlign: "center" },
});
