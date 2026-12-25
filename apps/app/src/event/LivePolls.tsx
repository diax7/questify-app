import type { Language, MessageKey } from "@questify/shared";
import { useCallback, useMemo, useState, type ComponentProps } from "react";
import { AccessibilityInfo, StyleSheet, View } from "react-native";
import { IDEA_ART, questArt } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import { Sheet } from "#src/components/Sheet.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { Tag } from "#src/components/Tag.tsx";
import type { Unsent } from "#src/event/answers.ts";
import type { CommunityNews } from "#src/event/community.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import type { LiveCard } from "#src/event/live-card.ts";
import type { Way } from "#src/event/moment.ts";
import { hasVoted, PollAfterVote, PollEntry, type PollProps } from "#src/event/PollEntry.tsx";
import { SendingContext } from "#src/event/sending.ts";
import { answers } from "#src/event/my-answers.ts";
import { finishedRounds } from "#src/event/my-rounds.ts";
import { toldOf } from "#src/event/outcome-text.ts";
import { endText } from "#src/event/span-until.ts";
import { useClock } from "#src/event/use-clock.ts";
import { useLiveCard } from "#src/event/use-live-card.ts";
import { openWay } from "#src/event/ways.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import type { Translate } from "#src/i18n/words.ts";
import { BigBeat } from "#src/seal/BigBeat.tsx";
import type { Taken } from "#src/seal/follow.ts";
import type { WaysOut } from "#src/seal/SealFoot.tsx";
import { SealPicture } from "#src/seal/SealPicture.tsx";
import { SealStage } from "#src/seal/SealStage.tsx";
import { useAward } from "#src/seal/use-award.ts";
import { WayOn } from "#src/seal/WayOn.tsx";

/** What each card is, said as it comes and drawn over it. */
const TITLES: Readonly<Record<LiveCard["kind"], MessageKey>> = {
  round: "play.game.passed",
  unsent: "moment.notSent",
  poll: "poll.live",
  results: "poll.resultsIn",
  community: "community.momentTitle",
  flash: "live.flash.title",
  boost: "live.boost.title",
};

/** And what stands on its edge, so it is known before a word is read. The two that take the whole screen have none. */
const CRESTS: Partial<Record<LiveCard["kind"], ArtName>> = {
  unsent: questArt("submission").icon,
  poll: questArt("vote").icon,
  results: questArt("vote").icon,
  flash: IDEA_ART.time,
  boost: IDEA_ART.doublePoints,
};

/** The kinds of quest that end on a card, for the seals they end in. */
const QUESTS: Partial<Record<LiveCard["kind"], string>> = { poll: "vote", round: "game" };

/** The card that is open, the seal it ends in, and the ways out of both. */
function useCards(eventId: string) {
  const { t } = useI18n();
  const { notePaid } = useEvent();
  const [type, setType] = useState<string | undefined>(undefined);
  const { taken, settling, picture, take, clear } = useAward(eventId, type);
  const { card, close: put } = useLiveCard(eventId, (due) => {
    setType(QUESTS[due.card.kind]);
    if (due.changes) notePaid();
    if (due.card.kind === "unsent") answers.told(due.card.unsent);
    if (due.card.kind === "round") {
      const { result, answer } = due.card.round;
      finishedRounds.shown(due.card.round);
      take({ questId: result.questId, answer });
    }
    AccessibilityInfo.announceForAccessibility(t(TITLES[due.card.kind]));
  });
  const close = useCallback(() => {
    put();
    clear();
  }, [put, clear]);
  const go = useCallback(
    (way: Way, questId?: string) => {
      close();
      openWay(way, eventId, questId);
    },
    [close, eventId],
  );
  const out = useMemo<WaysOut>(
    () => ({ back: () => go("quests"), way: go, next: (questId) => go("quest", questId) }),
    [go],
  );
  const vote: PollProps["onPaid"] = (quest, answer) => {
    take({ questId: quest.id, quest, answer });
    notePaid();
  };
  const refused: PollProps["onRefused"] = (answer) => {
    if (hasVoted(answer)) notePaid();
  };
  return { card, taken, settling, picture, close, go, out, vote, refused };
}

/** What it is, in two words under its picture. */
const CardTag = ({ label }: Readonly<{ label: string }>) => (
  <View style={s.tag}>
    <Tag tone="hot" label={label} />
  </View>
);

/** What happened, until when, and the way to it. */
function News({
  tag,
  title,
  fact,
  action,
}: Readonly<{
  tag: string;
  title: string;
  fact: string | undefined;
  action: Readonly<{ label: string; onPress: () => void }>;
}>) {
  return (
    <View>
      <CardTag label={tag} />
      <StateView size="section" title={title} fact={fact} action={action} />
    </View>
  );
}

/** An answer that did not get through after its player had left the quest: there it still stands as it was written. */
function NotSent({
  unsent: { quest, refused },
  go,
}: Readonly<{ unsent: Unsent; go: (way: Way, questId?: string) => void }>) {
  const { t, language } = useI18n();
  const why = refused.kind === "guidelines" ? null : toldOf(refused, t, language);
  return (
    <News
      tag={t(TITLES.unsent)}
      title={textIn(quest.title, language)}
      fact={why?.text}
      action={{ label: t("live.flash.open"), onPress: () => go("quest", quest.id) }}
    />
  );
}

/** A flash quest or double points (T-307), each with how long it lasts, in the words of a quest's own page. */
function Drop({
  card,
  go,
}: Readonly<{
  card: Extract<LiveCard, { kind: "flash" | "boost" }>;
  go: (way: Way, questId?: string) => void;
}>) {
  const { t, language } = useI18n();
  const now = useClock();
  const speech = { t, language, now };
  if (card.kind === "flash") {
    const { questId, title, closesAt } = card.flash;
    return (
      <News
        tag={t("live.flash.title")}
        title={textIn(title, language)}
        fact={endText(closesAt, speech)}
        action={{ label: t("live.flash.open"), onPress: () => go("quest", questId) }}
      />
    );
  }
  const { category, endsAt } = card.boost;
  return (
    <News
      tag={t("quests.boost.badge")}
      title={t("live.boost.title")}
      fact={`${textIn(category, language)} · ${endText(endsAt, speech)}`}
      action={{ label: t("nav.quests"), onPress: () => go("quests") }}
    />
  );
}

/** What a step of everybody's goal says: the organizer's own words, what it opened, or that it is reached. */
function wordsOf({ kind, step }: CommunityNews, t: Translate, language: Language): string {
  const { moment, target } = step.reward;
  if (kind === "unlocked")
    return target === undefined
      ? t("community.unlockedSurprise")
      : t("community.unlocked", { name: textIn(target.name, language) });
  const own = kind === "moment" && moment !== undefined ? textIn(moment, language) : "";
  return own === "" ? t("community.reached") : own;
}

/** Everybody together reached a step of their goal (FR-247, FR-407): the whole screen, as for a finished stage. */
function Together({
  card: { goal, news },
  close,
}: Readonly<{ card: Extract<LiveCard, { kind: "community" }>; close: () => void }>) {
  const { t, language } = useI18n();
  return (
    <BigBeat
      scene="goal"
      title={textIn(goal.title, language)}
      points={news.kind === "paid" ? (news.step.reward.points ?? 0) : 0}
      note={wordsOf(news, t, language)}
      footer={<WayOn label={t("common.continue")} onPress={close} />}
      onBack={close}
    />
  );
}

type Shown = ReturnType<typeof useCards> & Readonly<{ eventId: string }>;

/** The seal of a vote with what everybody voted under it, or of a game that was counted later. */
function Won({ card, taken, out, eventId }: Omit<Shown, "taken"> & Readonly<{ taken: Taken }>) {
  return (
    <SealStage eventId={eventId} taken={taken} out={out}>
      {card?.kind === "poll" ? <PollAfterVote questId={card.questId} /> : undefined}
    </SealStage>
  );
}

/** What the card says, and what can be done on it. */
function Told({
  card,
  close,
  go,
  vote,
  refused,
}: Pick<Shown, "card" | "close" | "go" | "vote" | "refused">) {
  const { t } = useI18n();
  switch (card?.kind) {
    case "poll":
    case "results":
      return (
        <>
          <CardTag label={t(TITLES[card.kind])} />
          <PollEntry
            key={card.questId}
            questId={card.questId}
            onPaid={vote}
            onRefused={refused}
            card
          />
        </>
      );
    case "community":
      return <Together card={card} close={close} />;
    case "unsent":
      return <NotSent unsent={card.unsent} go={go} />;
    case "flash":
    case "boost":
      return <Drop card={card} go={go} />;
    default:
      return null;
  }
}

const Content = ({ taken, ...shown }: Shown) =>
  taken === null ? <Told {...shown} /> : <Won {...shown} taken={taken} />;

/** How the sheet stands around a card: with its picture on the edge, or as a frame for what has the whole screen. */
function frameOf(
  card: LiveCard | null,
  taken: Taken | null,
): Pick<ComponentProps<typeof Sheet>, "visible" | "bare" | "crest" | "tone"> {
  if (card === null) return { visible: false };
  if (card.kind === "community") return { visible: true, bare: true, tone: "night" };
  // A game that was counted later has nothing to show before its seal.
  if (card.kind === "round" || taken !== null) return { visible: taken !== null, bare: true };
  return { visible: true, crest: CRESTS[card.kind] };
}

function Cards({ eventId }: Readonly<{ eventId: string }>) {
  const { t } = useI18n();
  const cards = useCards(eventId);
  const { card, taken, settling, picture, close, out } = cards;
  const [busy, setBusy] = useState(false);
  const sending = useMemo(() => ({ tell: setBusy, settling }), [settling]);
  return (
    <>
      <SealPicture {...picture} />
      <Sheet
        {...frameOf(card, taken)}
        title={card === null ? "" : t(TITLES[card.kind])}
        onClose={taken === null ? close : out.back}
        compact
        busy={busy || settling}
      >
        <SendingContext.Provider value={sending}>
          <Content {...cards} eventId={eventId} />
        </SendingContext.Provider>
      </Sheet>
    </>
  );
}

/**
 * What comes by itself over the event's tabs (FR-239), one card at a time and each once: how something ended that its
 * player had left behind, a live poll that has not been answered, its results, a step everybody reached together, a flash
 * quest, double points. A vote ends in its seal like every other quest. It waits for a calm screen: never over a game, a
 * quiz, a camera or another sheet. A poll that was closed stays on Home and on the trail.
 */
export function LivePolls() {
  const { eventId } = useEvent();
  return <Cards key={eventId} eventId={eventId} />;
}

// A tag keeps to the start of a column by itself, so it takes a row to stand in the middle.
const s = StyleSheet.create({ tag: { flexDirection: "row", justifyContent: "center" } });
