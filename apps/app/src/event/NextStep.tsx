import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c, formatNumber, playerTabs } from "@questify/shared";
import type { ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART, pictureKind, questArt, rankArt, TAB_ART } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import { CurrencyIcon } from "#src/components/Amount.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { useWordScale } from "#src/components/TextRoom.tsx";
import { countdown } from "#src/event/countdown.ts";
import { EndsTag, useClockFor } from "#src/event/EndsTag.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import type { Home, RankingAnswer } from "#src/event/home-api.ts";
import { wayFrom, type Moment, type Way } from "#src/event/moment.ts";
import { BESIDE, farewell, lieOf, PICTURE, titleType, type Fit } from "#src/event/next-card.ts";
import { rankOf } from "#src/event/place.ts";
import { useQuestList } from "#src/event/quest-list.ts";
import { QuestFacts } from "#src/event/QuestFacts.tsx";
import { recapOffered } from "#src/event/recap.ts";
import { resultsSoon } from "#src/event/results-soon.ts";
import { flashEnd, nextOpening, paysTwice } from "#src/event/running-now.ts";
import { shopClosed } from "#src/event/shop-window.ts";
import { stageFor } from "#src/event/stage.ts";
import { useClock } from "#src/event/use-clock.ts";
import { openWay, WAY_WORDS } from "#src/event/ways.ts";
import { startText, whenText } from "#src/event/when.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import type { Translate } from "#src/i18n/words.ts";

/** "Ends in 2 days", kept current; null for an event without dates, and the plain word once it is over. */
export function useCountdown(event: Home["event"]): string | null {
  const { t, language } = useI18n();
  const shown = countdown(event, useClock(), language);
  if (shown === null) return null;
  if (shown.kind === "ended") return t("eventHome.ended");
  if (shown.span === null)
    return t(shown.kind === "starts" ? "eventHome.startsSoon" : "eventHome.endsSoon");
  return t(shown.kind === "starts" ? "eventHome.startsIn" : "eventHome.endsIn", {
    span: shown.span,
  });
}

/** This player's place; while the ranking has not been read, the last one the server named. */
export const placeIn = (ranking: RankingAnswer | undefined, eventId: string): number | null =>
  ranking?.kind === "ranking" ? (ranking.ranking.me?.rank ?? null) : rankOf(eventId);

type Next = NonNullable<Home["upNext"]>;

/** The points of a quest; a quiz says whether they are its most or for each answer. */
function worth(next: Next, amount: string, t: Translate): string {
  if (next.type !== "quiz") return `\u2066+${amount}\u2069`;
  return t(next.quizMaxPoints === undefined ? "play.quiz.perAnswer" : "play.quiz.maximum", {
    points: amount,
  });
}

/** What the card of the next step has to fit on this phone. */
function useFit(): Fit {
  const { top, bottom } = useSafeAreaInsets();
  const window = useWindowDimensions();
  const scale = useWordScale();
  return { width: window.width, low: stageFor(window, top, bottom).low, scale };
}

/** A picture with a name beside it, and what else there is to say under the name. */
function Named({
  art,
  title,
  over = null,
  children,
}: Readonly<{
  art: ArtName;
  title: string;
  /** Stands over the name. */
  over?: ReactNode;
  children?: ReactNode;
}>) {
  const fit = useFit();
  const lie = lieOf(fit, title);
  const stacked = lie === "stacked" || lie === "bare";
  return (
    <View style={stacked ? s.stack : s.row}>
      {lie === "bare" ? null : <Art name={art} size={PICTURE[lie]} />}
      <View style={stacked ? s.under : s.words}>
        {over}
        <AppText variant="title" style={titleType(fit, title)}>
          {title}
        </AppText>
        {children}
      </View>
    </View>
  );
}

/** "Up next", and at the end of its line until when the quest runs, if it ends soon. */
function UpNext({ next, event }: Readonly<{ next: Next; event: Home["event"] }>) {
  const { t } = useI18n();
  const endsAt = flashEnd(useQuestList(event.id), next.questId);
  const now = useClockFor(endsAt);
  const runs = endsAt !== null && Date.parse(endsAt) > now;
  return (
    <View style={s.top}>
      <AppText variant="label" style={s.label}>
        {t("eventHome.upNext")}
      </AppText>
      {runs ? <EndsTag endsAt={endsAt} now={now} zone={event.timezone} /> : null}
    </View>
  );
}

/**
 * What the quest is worth, beside the event's coin, and that it pays twice now, as the trail says. A quest may be worth
 * nothing: then no number and no coin stand there.
 */
function Value({ next, event }: Readonly<{ next: Next; event: Home["event"] }>) {
  const { t, language } = useI18n();
  const twice = paysTwice(useQuestList(event.id), next.questId, useClock());
  if (next.points <= 0) return null;
  return (
    <View style={s.value}>
      <CurrencyIcon size={22} />
      <AppText variant="label" style={s.gold}>
        {worth(next, formatNumber(next.points, language), t)}
      </AppText>
      {twice ? (
        <Tag tone="hot" art={IDEA_ART.doublePoints} label={t("quests.boost.badge")} />
      ) : null}
    </View>
  );
}

/** The next quest: its name, where it is and how long it takes, what it is worth, and until when if it ends soon. */
function NextQuest({ next, event }: Readonly<{ next: Next; event: Home["event"] }>) {
  const { language } = useI18n();
  const named = { art: questArt(pictureKind(next)).icon, title: textIn(next.title, language) };
  const beside = lieOf(useFit(), named.title) === "beside";
  const line = <UpNext next={next} event={event} />;
  const value = <Value next={next} event={event} />;
  if (beside)
    return (
      <Named {...named} over={line}>
        <QuestFacts quest={next} whole />
        {value}
      </Named>
    );
  return (
    <View style={s.quest}>
      {line}
      <Named {...named} />
      <QuestFacts quest={next} whole>
        {value}
      </QuestFacts>
    </View>
  );
}

/** Across the top of the card while the event only rehearses: nothing that is won now stays (T-211). */
function RehearsalLine() {
  const { t } = useI18n();
  return (
    <View style={s.rehearsal}>
      <Ionicons name="construct-outline" size={16} color={c.ink} aria-hidden />
      <AppText variant="label" style={s.resets}>
        {t("town.rehearsal")}
      </AppText>
    </View>
  );
}

type Standing = Extract<Home["standing"], { status: "active" }>;
type Now = Readonly<{ home: Home; standing: Standing; moment: Moment }>;

/** What the card says when there is no quest to name; an empty `note` is left out. */
type Face = Readonly<{ art: ArtName; title: string; note: string }>;

type Facts = Readonly<{
  t: Translate;
  /** What it all came to, once the event is over. */
  final: string;
  /** The medal of the first three. */
  medal: ArtName | null;
  starts: string;
  venue: string;
  /** When the next quest opens, if that is known. */
  opens: string;
}>;

const FACES: Readonly<Record<Exclude<Moment, "quest">, (facts: Facts) => Face>> = {
  // How long it is until then stands on the road above.
  before: ({ t, starts, venue }) => ({
    art: IDEA_ART.shut,
    title: starts === "" ? t("town.opensSoon") : starts,
    note: venue,
  }),
  browse: ({ t }) => ({ art: TAB_ART.quests, title: t("trail.availableFilter"), note: "" }),
  // The place stands right below, beside the points.
  all: ({ t }) => ({ art: IDEA_ART.light, title: t("town.allDone"), note: "" }),
  between: ({ t, opens }) => ({ art: "post-unlit", title: t("town.moreSoon"), note: opens }),
  over: ({ t, final, medal }) => ({
    art: medal ?? IDEA_ART.shut,
    title: t("town.over"),
    note: final,
  }),
};

function useFace({ home, standing, moment }: Now, place: number | null): Face {
  const { t, language } = useI18n();
  const now = useClock();
  const { id, startsAt, timezone, venue } = home.event;
  const opens = nextOpening(useQuestList(id), now);
  const time = (at: string) => whenText(at, now, timezone, language);
  return FACES[moment === "quest" ? "browse" : moment]({
    t,
    final: farewell({ place, score: standing.score, ranked: home.rankingOn }, t, language),
    medal: place === null ? null : rankArt(place),
    starts: startsAt === null ? "" : startText(startsAt, timezone, language),
    venue: textIn(venue, language),
    opens: opens === null ? "" : t("quests.opens", { time: time(opens) }),
  });
}

/** Which places are open to this player now; the first that makes sense gets the button. */
function useWay(home: Home, moment: Moment): Way {
  const { featureOn, layout } = useEvent();
  const shop = playerTabs(featureOn, layout.bar).some((item) => item.tab === "rewards");
  return wayFrom(moment, {
    agenda: featureOn("agenda"),
    rewards: shop && !shopClosed(home.shopWindow),
    ranking: home.rankingOn,
    recap: recapOffered(home),
  });
}

/** What is still being checked when the event ends; before that it stands under the points. */
function StillWaits({ standing, moment }: Omit<Now, "home">) {
  const { t, language } = useI18n();
  if (moment !== "over" || standing.pendingPoints === 0) return null;
  const points = formatNumber(standing.pendingPoints, language);
  return <Tag tone="hot" label={t("eventHome.pendingPoints", { points })} />;
}

/** The one thing to do now, whatever the moment (ADR-844): a picture, a name and one button. */
export function NextStep({
  ranking,
  ...now
}: Now & Readonly<{ ranking: RankingAnswer | undefined }>) {
  const { t } = useI18n();
  const { home, moment } = now;
  const eventId = home.event.id;
  const soon = resultsSoon(home);
  const face = useFace(now, home.rankingOn && !soon ? placeIn(ranking, eventId) : null);
  const way = useWay(home, moment);
  const next = moment === "quest" ? home.upNext : null;
  return (
    <Card style={s.card}>
      {home.event.rehearsal ? <RehearsalLine /> : null}
      {next === null ? (
        <Named art={face.art} title={face.title}>
          {face.note === "" ? null : <AppText muted>{face.note}</AppText>}
          {soon ? <Tag art={IDEA_ART.time} label={t("passport.rankPending")} /> : null}
          <StillWaits standing={now.standing} moment={moment} />
        </Named>
      ) : (
        <NextQuest next={next} event={home.event} />
      )}
      <Button label={t(WAY_WORDS[way])} onPress={() => openWay(way, eventId, next?.questId)} />
    </Card>
  );
}

const s = StyleSheet.create({
  card: { gap: 14, borderRadius: 24, boxShadow: "0 10px 26px #4A2C1033" },
  quest: { gap: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: BESIDE },
  words: { flex: 1, gap: 2 },
  stack: { alignItems: "flex-start", gap: 6 },
  under: { alignSelf: "stretch", gap: 2 },
  top: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: 8,
  },
  label: { fontSize: 13, lineHeight: 19, color: c.brassInk },
  value: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  gold: { color: c.brassInk, fontSize: 17, lineHeight: 25 },
  // From edge to edge of the card, like a ribbon sewn along its top.
  rehearsal: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 28,
    marginTop: -16,
    marginHorizontal: -16,
    paddingHorizontal: 14,
    paddingVertical: 4,
    backgroundColor: c.gold,
  },
  resets: { flexShrink: 1, fontSize: 13, lineHeight: 19, color: c.ink },
});
