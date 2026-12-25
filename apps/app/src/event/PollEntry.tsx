import { formatNumber } from "@questify/shared";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { IDEA_ART } from "#src/art/meaning.ts";
import { Amount } from "#src/components/Amount.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { Note } from "#src/components/Note.tsx";
import { Tag } from "#src/components/Tag.tsx";
import type { PayingQuest } from "#src/event/award.ts";
import { ChoiceList } from "#src/event/ChoiceList.tsx";
import type { EntryProps } from "#src/event/entry.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import type { Refused } from "#src/event/outcome-text.ts";
import { castVote, secondsLeft } from "#src/event/plays.ts";
import { PollResults } from "#src/event/PollResults.tsx";
import { countsDown, fetchPoll, pollSpan, toggleChoice, type PollView } from "#src/event/polls.ts";
import { SendButton } from "#src/event/SendButton.tsx";
import { useSending } from "#src/event/sending.ts";
import { noteSeenPolls } from "#src/event/told-cards.ts";
import { useRefusal } from "#src/event/use-refusal.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { useRead } from "#src/questify/use-read.ts";

type PollRead = Readonly<{ view: PollView | "off"; receivedAt: number }>;

/** A live poll, read again when the page comes back; a quest that is none any more is a read that failed. */
export function usePoll(questId: string) {
  return useRead<PollRead>(async () => {
    const view = await fetchPoll(api.session, questId);
    return view === undefined || view === "not_live" ? null : { view, receivedAt: Date.now() };
  }, [questId]);
}

/** The results of a poll the player has voted in, read again now that they have: they stand under the seal. */
export function PollAfterVote({ questId }: Readonly<{ questId: string }>) {
  const { data } = usePoll(questId);
  return data === null || data.view === "off" ? null : <PollResults view={data.view} />;
}

/** The seconds left by the server's clock, counted once a second. */
function useSecondsLeft(closesAt: string, serverNow: string, receivedAt: number): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return secondsLeft(closesAt, { serverNow, receivedAt }, now) ?? 0;
}

/** A live poll as a quest, for its seal: a poll that just began is newer than the list the phone holds. */
const questOf = (id: string, { title, points }: PollView): PayingQuest => ({
  id,
  type: "vote",
  title,
  points,
});

/** They have voted, and the answer to that was lost on its way back. */
export const hasVoted = (answer: Refused): boolean =>
  answer.kind === "refused" && answer.code === "already_voted";

export type PollProps = Pick<EntryProps, "onRefused"> &
  Readonly<{
    questId: string;
    onPaid: (quest: PayingQuest, ...paid: Parameters<EntryProps["onPaid"]>) => void;
    /** On its own card, with no quest's page around it that says what it asks and what it gives. */
    card?: boolean;
  }>;

function Heading({ view }: Readonly<{ view: PollView }>) {
  const { language } = useI18n();
  return (
    <View style={s.heading}>
      <AppText variant="title" accessibilityRole="header" style={s.title}>
        {textIn(view.title, language)}
      </AppText>
      {view.points > 0 ? (
        <Amount amount={formatNumber(view.points, language)} form="compact" variant="label" />
      ) : null}
    </View>
  );
}

/** What a voter has to know: that more than one may be taken, and how long there is. The marks say the rest. */
function Rules({
  several,
  left,
  clock,
}: Readonly<{ several: boolean; left: number; clock: boolean }>) {
  const { t, language } = useI18n();
  if (!several && !clock) return null;
  const time = pollSpan(left, language);
  return (
    <View style={s.rules}>
      {several ? <AppText variant="label">{t("poll.pickSeveral")}</AppText> : null}
      {clock ? <Tag tone="hot" art={IDEA_ART.time} label={t("poll.closesIn", { time })} /> : null}
    </View>
  );
}

/** The options of a poll that is open, with its clock and Vote. */
function Ballot({
  view,
  left,
  questId,
  card,
  reread,
  onPaid,
  onRefused,
}: PollProps & Readonly<{ view: PollView; left: number; reread: () => void }>) {
  const { t } = useI18n();
  const { busy, send } = useSending();
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const { refuse, ...refusal } = useRefusal();
  const several = view.choices === "several";
  const vote = async () => {
    refuse(null);
    const answer = await send(chosen.join(","), (key) =>
      castVote(api.session, questId, chosen, key),
    );
    if (answer === null) return;
    if (answer.kind === "voted") {
      onPaid(questOf(questId, view), answer, { under: <PollAfterVote questId={questId} /> });
      return;
    }
    refuse(answer);
    // What they voted then takes the ballot's place.
    if (hasVoted(answer)) reread();
    onRefused(answer);
  };
  return (
    <>
      {/* On its quest's page the line under the name says when it ends, until every second counts. */}
      <Rules several={several} left={left} clock={card === true || countsDown(left)} />
      <ChoiceList
        choices={view.options}
        chosen={chosen}
        several={several}
        disabled={busy}
        onChoose={(id) => setChosen((current) => toggleChoice(current, id, view.choices))}
      />
      <SendButton
        refusal={refusal}
        label={t("play.vote.send")}
        busy={busy}
        disabled={chosen.length === 0}
        onPress={() => void vote()}
      />
    </>
  );
}

/** The organizer has switched live polls off (T-602c). */
function PollsOff() {
  const { t } = useI18n();
  return <Note art={IDEA_ART.shut} text={t("play.pollsOff")} />;
}

/** A poll that takes no vote of this player any more: they have voted, or it has closed. */
function Counted({ view }: Readonly<{ view: PollView }>) {
  const { t } = useI18n();
  const missed = view.closed && view.mine.length === 0;
  return (
    <>
      {missed ? <Note art={IDEA_ART.shut} text={t("poll.closed")} /> : null}
      <PollResults view={view} />
    </>
  );
}

function Poll({
  view,
  receivedAt,
  reread,
  card = false,
  ...ballot
}: PollProps & Readonly<{ view: PollView; receivedAt: number; reread: () => void }>) {
  const left = useSecondsLeft(view.closesAt, view.serverNow, receivedAt);
  const closed = view.closed || left === 0;
  // It closed on the open page: from now on its results may be shown.
  const justClosed = closed && !view.closed;
  useEffect(() => {
    if (justClosed) reread();
  }, [justClosed, reread]);
  return (
    <>
      {card ? <Heading view={view} /> : null}
      {closed || view.mine.length > 0 ? (
        <Counted view={{ ...view, closed }} />
      ) : (
        <Ballot {...ballot} card={card} view={view} left={left} reread={reread} />
      )}
    </>
  );
}

/**
 * A live poll (FR-239 to FR-242): its options as one choice or several, a countdown on the server's clock and Vote; after
 * it, or once it has closed, the results its policy allows. The same on a quest's page and on the card that comes by
 * itself.
 */
export function PollEntry(props: PollProps) {
  const { questId, card = false } = props;
  const { eventId } = useEvent();
  const read = usePoll(questId);
  // Whoever has its page open need not be asked again by its card.
  useEffect(() => {
    if (!card) void noteSeenPolls(keyValueStore, eventId, [questId]);
  }, [card, eventId, questId]);
  return (
    <Loaded read={read} size="section" rows={3}>
      {({ view, receivedAt }) =>
        view === "off" ? (
          <PollsOff />
        ) : (
          <Poll {...props} view={view} receivedAt={receivedAt} reread={read.retry} />
        )
      }
    </Loaded>
  );
}

const s = StyleSheet.create({
  heading: { alignItems: "center", gap: 6 },
  title: { textAlign: "center" },
  rules: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
});
