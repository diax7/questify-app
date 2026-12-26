import { isCardKey, type HomeBlock, type HomeContent } from "@questify/shared";
import { router } from "expo-router";
import { Fragment, type ReactNode } from "react";
import { Row, Rows } from "#src/components/Row.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { BannerBlock } from "#src/event/BannerBlock.tsx";
import { Coming, useLast } from "#src/event/Coming.tsx";
import { CommunityBar } from "#src/event/CommunityBar.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import { goalStands } from "#src/event/goal.ts";
import { GoalCard } from "#src/event/GoalCard.tsx";
import type { ListPart } from "#src/event/Halves.tsx";
import type { Home, HomeGoal, Ranking, RankingAnswer } from "#src/event/home-api.ts";
import { CountdownBlock, FeaturedBlock, PageBlock, TextCardBlock } from "#src/event/HomeBlocks.tsx";
import { doorsOf, emptyPages, homeParts, type Door, type HomePart } from "#src/event/home-order.ts";
import type { Around } from "#src/event/around.ts";
import { useLive } from "#src/event/LiveContext.tsx";
import type { Moment } from "#src/event/moment.ts";
import { NewsBlock } from "#src/event/NewsBlock.tsx";
import { PhotoWall } from "#src/event/PhotoWall.tsx";
import { DOORS, linksThatLead, QuickLinks, type Way } from "#src/event/QuickLinks.tsx";
import { resultsSoon } from "#src/event/results-soon.ts";
import { shutWords } from "#src/event/shut-words.ts";
import { SponsorStrip } from "#src/event/SponsorStrip.tsx";
import { StreakBlock } from "#src/event/StreakBlock.tsx";
import { PodiumBlock, TopThree } from "#src/event/TopThree.tsx";
import { useClock } from "#src/event/use-clock.ts";
import { useSponsors } from "#src/event/useSponsors.ts";
import { openWay } from "#src/event/ways.ts";
import { useI18n } from "#src/i18n/provider.tsx";

/** What the list is drawn from, for a player who is in the event. */
export type Inside = Readonly<{
  home: Home;
  moment: Moment;
  around: Around;
  ranking: RankingAnswer | undefined;
  /** The blocks and cards the organizer shows, in their order. */
  shown: Parameters<typeof homeParts>[0];
}>;

type Drawn = Inside &
  Readonly<{
    content: HomeContent;
    links: readonly Way[];
    doors: readonly Door[];
    zone: string;
    eventId: string;
  }>;

/** What everybody in the event reaches together, while there is such a goal. */
function Community({ zone }: Readonly<{ zone: string }>) {
  const { community } = useLive();
  const shown = useLast(community, community !== null);
  return (
    <Coming open={community !== null}>
      {shown === null ? null : <CommunityBar card={shown} zone={zone} />}
    </Coming>
  );
}

function Sponsors({ eventId }: Readonly<{ eventId: string }>) {
  const { sponsors } = useSponsors();
  return <SponsorStrip eventId={eventId} sponsors={sponsors} />;
}

/** The prize the player saves for, which opens in the shop; also what keeps it from them now, whatever their points say. */
function OwnGoal({ goal, ...at }: Readonly<{ goal: HomeGoal; eventId: string; zone: string }>) {
  const { t, language } = useI18n();
  const now = useClock();
  const { shut, opensAt, rewardId } = goal;
  // That it is gone, or waits for a goal of everybody, the card says itself.
  const free = shut !== null && !goal.soldOut && goal.communityLock === null;
  const why = free ? shutWords(shut, opensAt, { t, language, now, zone: at.zone }) : null;
  return (
    <GoalCard
      {...at}
      goal={goal}
      shut={shut !== null}
      facts={why === null ? null : <Tag {...why} />}
      onPress={() => openWay("rewards", at.eventId, rewardId)}
    />
  );
}

/** Something was earned, spent or sent already, so the history has something to tell. */
const hasHistory = ({ standing }: Home): boolean =>
  standing.status === "active" &&
  standing.questsDone + standing.score + standing.balance + standing.pendingPoints > 0;

/** The pages behind Home that no layout can hide (FR-1750). `doors` are those that have no button above. */
function Links({ home, doors }: Readonly<{ home: Home; doors: readonly Door[] }>) {
  const { t } = useI18n();
  const eventId = home.event.id;
  const page = (name: string) => () => router.push(`/event/${eventId}/${name}`);
  return (
    <Rows>
      {doors.map((door) => (
        <Row key={door} art={DOORS[door].art} title={t(DOORS[door].title)} onPress={page(door)} />
      ))}
      {hasHistory(home) ? (
        <Row icon="receipt-outline" title={t("history.title")} onPress={page("history")} />
      ) : null}
      <Row icon="information-circle-outline" title={t("eventHome.info")} onPress={page("info")} />
    </Rows>
  );
}

/** The ranking once somebody stands in it, and not between the event's end and its results (ADR-906). */
const leaders = ({ home, ranking }: Pick<Drawn, "home" | "ranking">): Ranking | null =>
  ranking?.kind === "ranking" && ranking.ranking.rows.length > 0 && !resultsSoon(home)
    ? ranking.ranking
    : null;

const nothing = () => null;

/** How each block draws itself, or nothing when it has nothing to say at this moment of the event. */
const BLOCKS: Readonly<Record<HomeBlock | "photos", (props: Drawn) => ReactNode>> = {
  // These stand in a place of their own above the list (`HomePlace`).
  countdown: nothing,
  upNext: nothing,
  standing: nothing,
  prizes: nothing,
  banner: ({ home, content }) => <BannerBlock event={home.event} slides={content.banner} />,
  live: ({ zone }) => <Community zone={zone} />,
  // Before the event there is nothing to save with: "What you can win" stands higher up.
  goal: ({ home, moment, eventId, zone }) =>
    home.goal === null ||
    moment === "before" ||
    !goalStands(home.goal, moment === "over") ? null : (
      <OwnGoal eventId={eventId} goal={home.goal} zone={zone} />
    ),
  // Its words speak of today, which only a running event has.
  streak: ({ home, moment }) =>
    home.streak === null || moment === "before" || moment === "over" ? null : (
      <StreakBlock streak={home.streak} />
    ),
  announcements: ({ around, eventId, zone }) =>
    around.news.length === 0 ? null : (
      <NewsBlock eventId={eventId} news={around.news} zone={zone} />
    ),
  featured: ({ home, content, moment }) =>
    content.featured === null || moment === "over" ? null : (
      <FeaturedBlock
        target={content.featured}
        except={moment === "quest" ? home.upNext?.questId : undefined}
        early={moment === "before"}
      />
    ),
  ranking: (props) => {
    const { eventId } = props;
    const found = leaders(props);
    return found === null ? null : <TopThree eventId={eventId} ranking={found} />;
  },
  podium: (props) => {
    const { eventId } = props;
    const found = leaders(props);
    return found === null ? null : <PodiumBlock eventId={eventId} ranking={found} />;
  },
  quickLinks: ({ links, doors }) => <QuickLinks links={links} doors={doors} />,
  page: ({ content }) => (content.page === null ? null : <PageBlock page={content.page} />),
  photos: ({ around, eventId }) =>
    around.photos.length === 0 ? null : <PhotoWall eventId={eventId} photos={around.photos} />,
  sponsors: ({ eventId }) => <Sponsors eventId={eventId} />,
  links: ({ home, doors, shown }) => (
    <Links home={home} doors={shown.includes("quickLinks") ? [] : doors} />
  ),
};

/** One of the organizer's cards, by its place in the order (`card:<id>`); nothing when the card is gone. */
function OwnCard({ part, content }: Readonly<{ part: string; content: HomeContent }>) {
  const card = content.cards.find((one) => `card:${one.id}` === part);
  if (card === undefined) return null;
  return card.kind === "text" ? <TextCardBlock card={card} /> : <CountdownBlock card={card} />;
}

const drawn = (part: HomePart, props: Drawn): ReactNode =>
  isCardKey(part) ? <OwnCard part={part} content={props.content} /> : BLOCKS[part](props);

/** The organizer's part of Home (T-606, FR-1749): the blocks and cards they show, in the order they gave them. */
export function useHomeParts(props: Inside): readonly ListPart[] {
  const { featureOn, layout } = useEvent();
  const { content } = layout;
  const { home, around, shown } = props;
  const there = {
    agenda: (around.sessions?.length ?? 0) > 0,
    maps: (around.maps?.maps.length ?? 0) > 0,
  };
  const links = linksThatLead(content.quickLinks, featureOn, emptyPages(around));
  const all: Drawn = {
    ...props,
    content,
    links,
    doors: doorsOf(there, shown.includes("quickLinks") ? links.map(({ outcome }) => outcome) : []),
    zone: home.event.timezone,
    eventId: home.event.id,
  };
  return homeParts(shown, around.photos.length > 0).map((part) => ({
    key: part,
    block: drawn(part, all),
  }));
}

/** The same parts one under the other. */
export function HomeList(props: Inside) {
  return useHomeParts(props).map(({ key, block }) => <Fragment key={key}>{block}</Fragment>);
}

/** What the organizer wrote, for a person who waits to be let in: their pictures, their cards, their page. */
const FOR_THOSE_WHO_WAIT: ReadonlySet<HomePart> = new Set(["banner", "page"]);

export function WaitingList({ home, shown }: Pick<Inside, "home" | "shown">) {
  const { content } = useEvent().layout;
  const parts = homeParts(shown, false).filter(
    (part) => isCardKey(part) || FOR_THOSE_WHO_WAIT.has(part),
  );
  return (
    <>
      {parts.map((part) => {
        if (part === "banner")
          return <BannerBlock key={part} event={home.event} slides={content.banner} />;
        if (part === "page")
          return content.page === null ? null : <PageBlock key={part} page={content.page} />;
        return <OwnCard key={part} part={part} content={content} />;
      })}
    </>
  );
}
