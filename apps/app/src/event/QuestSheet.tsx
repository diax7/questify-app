import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "#src/api/app-session.ts";
import { Sheet } from "#src/components/Sheet.tsx";
import type { Paid } from "#src/event/award.ts";
import type { PaidWith } from "#src/event/entry.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import { useClosedElsewhere } from "#src/event/open-pages.ts";
import type { Refused } from "#src/event/outcome-text.ts";
import { QuestPage } from "#src/event/QuestPage.tsx";
import { fetchQuests, type CompletionAnswer, type Quest } from "#src/event/quests-api.ts";
import { SendingContext } from "#src/event/sending.ts";
import { useFinishedRound } from "#src/event/use-finished-rounds.ts";
import { openWay } from "#src/event/ways.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { follow, type Taken } from "#src/seal/follow.ts";
import { sealKind } from "#src/seal/kind.ts";
import type { WaysOut } from "#src/seal/SealFoot.tsx";
import { SealPicture } from "#src/seal/SealPicture.tsx";
import { SealStage } from "#src/seal/SealStage.tsx";
import { useUnheard } from "#src/seal/unheard.ts";
import { useAward } from "#src/seal/use-award.ts";
import { toQuest, WayOn } from "#src/seal/WayOn.tsx";

type SheetProps = Readonly<{
  /** The quest whose page stands open; keep the sheet mounted without one, so it can fall. */
  quest: Quest | undefined;
  /** Of the event, for deadlines. */
  timeZone: string;
  onClose: () => void;
  /** A refusal after which the list behind is out of date. */
  onCompleted: (answer: CompletionAnswer) => void;
  /** The next stop as the screen behind draws it, for the page of a quest that is done. */
  next?: Quest | null | undefined;
  /** "Up next" was pressed: the screen behind hands this same sheet that quest, so nothing closes and opens. */
  onNext?: ((questId: string) => void) | undefined;
}>;

/** A quest that was finished on its page: as it was then, and what stands under its wins. */
type Finished = Readonly<{
  quest: Quest;
  under: ReactNode;
  /** Its page still has something to show before the seal, such as the last right answer. */
  held: boolean;
}>;

type Seal = Readonly<{ taken: Taken; under: ReactNode }>;

/** Hears of a payment: the quest as it was played, and the answer. */
type OnPaid = (played: Quest, answer: Paid, more?: PaidWith) => void;

/** What has the page now: the quest as it was played, and its seal once that has shown what it still had to. */
function onPage(
  quest: Quest | undefined,
  finished: Finished | null,
  { taken, settling }: Pick<ReturnType<typeof useAward>, "taken" | "settling">,
): Readonly<{ shown: Quest | undefined; seal: Seal | null; settling: boolean }> {
  // The list may lose a finished quest, or its screen close the page: its seal stands until it is left.
  if (finished === null || (quest !== undefined && quest.id !== finished.quest.id))
    return { shown: quest, seal: null, settling: false };
  const { quest: shown, held, under } = finished;
  if (held) return { shown, seal: null, settling: false };
  return { shown, seal: taken === null ? null : { taken, under }, settling };
}

/** Takes what is paid on the page, and shows it there for as long as its quest is the one that stands open. */
function useFinished(quest: Quest | undefined) {
  const { eventId } = useEvent();
  const [finished, setFinished] = useState<Finished | null>(null);
  const { picture, take, clear, ...award } = useAward(eventId, sealKind(quest));
  const open = useRef<string | undefined>(undefined);
  open.current = quest?.id;
  /** The game whose lost last try has the page: the list tells of it, and so does its round, whichever comes first. */
  const lost = useRef<string | undefined>(undefined);
  const paid: OnPaid = (played, answer, more = {}) => {
    if (answer.spent === true && lost.current === played.id) return;
    lost.current = answer.spent === true ? played.id : undefined;
    const receipt = { questId: played.id, quest: played, answer };
    // Somebody who closed the page while a photo was still on its way is not called back to it.
    if (open.current === played.id) {
      take(receipt);
      setFinished({ quest: played, under: more.under, held: more.hold === true });
    } else follow(api.session, eventId, receipt, () => undefined);
  };
  const putAway = useCallback(() => {
    lost.current = undefined;
    clear();
    setFinished(null);
  }, [clear]);
  return {
    ...onPage(quest, finished, award),
    picture,
    /** Nothing was finished here that has not been put away. */
    idle: finished === null,
    paid,
    seen: () => setFinished((now) => (now === null ? null : { ...now, held: false })),
    putAway,
  };
}

/**
 * What takes every payment of the quest that stands open: one that is played here, and while its page `listens` also one
 * that only the list tells of. Each of them has one seal: the list says nothing new of an answer that was taken here, and
 * a game that waits to be counted brings an answer of its own.
 */
function usePaid(quest: Quest | undefined, listens: boolean, paid: OnPaid): OnPaid {
  const { eventId } = useEvent();
  const waits = useFinishedRound(quest?.id ?? "") !== undefined;
  const heard = useUnheard(eventId, quest?.id, listens && !waits, paid);
  return (...payment) => {
    paid(...payment);
    heard();
  };
}

/** The ways on from the seal and from the page of a quest that is done. They all put the seal away first. */
function useWaysOut(
  putAway: () => void,
  { onClose, onNext }: Pick<SheetProps, "onClose" | "onNext">,
): WaysOut {
  const { eventId } = useEvent();
  return useMemo(() => {
    const back = () => {
      putAway();
      onClose();
    };
    return {
      back,
      way: (way) => {
        back();
        openWay(way, eventId);
      },
      next: (questId) => {
        putAway();
        if (onNext !== undefined) {
          onNext(questId);
          return;
        }
        onClose();
        openWay("quest", eventId, questId);
      },
    };
  }, [eventId, putAway, onClose, onNext]);
}

/** Whether an answer of the quest that stands open is on its way: its page stays until it is there. */
function useBusy(questId: string | undefined) {
  const [sending, setSending] = useState<string | undefined>(undefined);
  const tell = useCallback(
    (on: boolean) => setSending((now) => (on ? questId : now === questId ? undefined : now)),
    [questId],
  );
  return { busy: sending !== undefined && sending === questId, tell };
}

/** The server has an answer of this player already, one of which this page never heard. */
const HAS_ONE = new Set([
  "already_voted",
  "already_answered",
  "already_completed",
  "submission_pending",
]);

/** Refusals after which the list behind says something else than the page: what that answer paid stands only there. */
function useRefused(onCompleted: SheetProps["onCompleted"]): (answer: Refused) => void {
  const { eventId } = useEvent();
  return (answer) => {
    if (answer.kind === "reload" || answer.kind === "limit" || answer.kind === "not_open")
      onCompleted(answer);
    else if (answer.kind === "refused" && HAS_ONE.has(answer.code))
      void fetchQuests(api.session, eventId);
  };
}

/** The next stop, for the page of a quest that has nothing left to do. */
function followingOf(shown: Quest | undefined, next: Quest | null | undefined): Quest | null {
  if (shown === undefined || !next || next.id === shown.id) return null;
  return shown.state === "done" || shown.waiting > 0 ? next : null;
}

/**
 * The page of a quest (FR-222), which is also where it is played and where its seal falls once it is finished: one sheet
 * from the first look to the way on. "Up next" only changes what it holds.
 */
export function QuestSheet({ quest, onClose, next, onNext, ...page }: SheetProps) {
  const { t, language } = useI18n();
  const { shown, seal, settling, picture, idle, paid, seen, putAway } = useFinished(quest);
  const out = useWaysOut(putAway, { onClose, onNext });
  const { over, inFront } = useClosedElsewhere(out.back);
  const { busy, tell } = useBusy(shown?.id);
  // What is paid on a page over this one, such as the scanner's, has its seal there.
  const onPaid = usePaid(quest, inFront && idle && !busy, paid);
  const following = followingOf(shown, next);
  const frame = useMemo(() => ({ tell, settling }), [tell, settling]);
  return (
    <>
      <SealPicture {...picture} />
      <Sheet
        visible={shown !== undefined && !over}
        title={shown === undefined ? "" : textIn(shown.title, language)}
        onClose={out.back}
        compact
        page
        bare={seal !== null}
        busy={busy || settling}
        footer={
          following === null ? undefined : (
            <WayOn
              {...toQuest(t("eventHome.upNext"), following, language)}
              onPress={() => out.next(following.id)}
            />
          )
        }
      >
        <SendingContext.Provider value={frame}>
          <Inside {...page} shown={shown} seal={seal} out={out} onPaid={onPaid} onSeen={seen} />
        </SendingContext.Provider>
      </Sheet>
    </>
  );
}

/** The page of the quest, or the seal that has taken its place. */
function Inside({
  shown,
  seal,
  out,
  timeZone,
  onPaid,
  onSeen,
  onCompleted,
}: Pick<SheetProps, "timeZone" | "onCompleted"> &
  Readonly<{
    shown: Quest | undefined;
    seal: Seal | null;
    out: WaysOut;
    onPaid: OnPaid;
    onSeen: () => void;
  }>) {
  const { eventId } = useEvent();
  const onRefused = useRefused(onCompleted);
  if (seal !== null)
    return (
      <SealStage key={seal.taken.questId} eventId={eventId} taken={seal.taken} out={out}>
        {seal.under}
      </SealStage>
    );
  if (shown === undefined) return null;
  return (
    <QuestPage
      key={shown.id}
      quest={shown}
      timeZone={timeZone}
      onPaid={(answer, more) => onPaid(shown, answer, more)}
      onSeen={onSeen}
      onBack={out.back}
      onRefused={onRefused}
    />
  );
}
