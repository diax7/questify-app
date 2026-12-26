import { placeOfPlayer } from "#src/preview/ranking";
import type { PlayerQuests } from "#src/preview/quests";
import { textOf, type PreviewStanding, type Sample } from "#src/preview/sample";
import { goalOf, shopWindowOf } from "#src/preview/shop";
import type { PreviewStreak, PreviewTeam } from "#src/preview/team";
import type { EventStreak } from "#src/streaks/streaks";

/** The event's Home as the sample player reads it (`GET /v1/events/{id}/home`, `apps/api/src/home/home.ts`). */

type NextQuest = PlayerQuests["next"];

const upNextOf = (next: NextQuest) =>
  next === undefined
    ? null
    : {
        questId: next.id,
        title: next.title,
        points: next.points,
        type: next.type,
        ...("quizMaxPoints" in next ? { quizMaxPoints: next.quizMaxPoints } : {}),
        submission: next.submission,
        placeName: next.placeName,
        minutes: next.minutes,
      };

/** The days in a row behind the player at each standing. */
const STREAK_DAYS: Readonly<Record<PreviewStanding, number>> = {
  before: 0,
  first: 0,
  halfway: 2,
  done: 3,
  after: 3,
};

/** The player's day streak, for an event of several days whose team switched it on. */
const streakOf = (streak: PreviewStreak | null, sample: Sample): EventStreak | null =>
  streak === null || !streak.enabled || !streak.multiDay
    ? null
    : {
        days: STREAK_DAYS[sample.standing],
        playedToday: sample.standing !== "before" && sample.standing !== "first",
        closedToday: false,
        bonusPoints: streak.bonusPoints,
      };

/** The place the finale calls out: only the first three have one (FR-407). */
const finalePlace = (place: number | null): number | null =>
  place !== null && place <= 3 ? place : null;

const eventOf = (team: PreviewTeam, sample: Sample) => ({
  id: team.event.id,
  name: textOf(team.event.name),
  venue: textOf(team.event.venue),
  startsAt: sample.at(team.event.startsAt),
  endsAt: sample.at(team.event.endsAt),
  timezone: team.event.timezone,
  statusNow: sample.statusNow,
  rehearsal: false,
  locationPrompt: false,
});

export function homeBody(
  team: PreviewTeam,
  sample: Sample,
  quests: PlayerQuests,
  on: (feature: string) => boolean,
) {
  const { score } = quests;
  const shop = on("shop") ? team.shop : null;
  return {
    event: eventOf(team, sample),
    standing: {
      status: "active",
      score,
      balance: score,
      pendingPoints: 0,
      questsDone: quests.quests.filter((quest) => quest.state === "done").length,
      questsTotal: quests.quests.length,
    },
    upNext: upNextOf(quests.next),
    goal: shop === null ? null : goalOf(team.rewards, shop, sample, score),
    shopWindow: shop === null ? null : shopWindowOf(team.event, shop, sample),
    win: null,
    finale:
      sample.standing === "after" ? { place: finalePlace(placeOfPlayer(sample, quests)) } : null,
    rankingOn: on("ranking"),
    help: { unread: 0 },
    streak: streakOf(team.streak, sample),
    photos: false,
    photoWall: false,
  };
}
