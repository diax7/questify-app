import {
  achievementsAdminListSchema,
  achievementsSchema,
  adminAccountsSchema,
  adminDailyQuestionsSchema,
  adminInvitationQueueSchema,
  adminLogSchema,
  adminQuestifySchema,
  allowPageSchema,
  announcementPageSchema,
  changeSetListSchema,
  citiesSchema,
  consentHistorySchema,
  consoleFeatureRequestsSchema,
  consoleOverviewSchema,
  economySchema,
  eventHistorySchema,
  eventLayersSchema,
  eventRecapSchema,
  featureUsagePageSchema,
  flagsAnswerSchema,
  forYouSchema,
  groupPushListSchema,
  healthViewSchema,
  helpAdminListSchema,
  helpPublicSchema,
  interestsSchema,
  invitationCampaignsSchema,
  itemsAdminListSchema,
  legalAdminListSchema,
  levelRewardsSchema,
  lockerSchema,
  matrixSchema,
  memberAnnouncementSchema,
  memberMapsSchema,
  memberSessionListSchema,
  memberSponsorsSchema,
  messageTemplateAdminListSchema,
  notificationListSchema,
  operatorActivitySchema,
  operatorSessionListSchema,
  ownDailySchema,
  ownEventsSchema,
  participationSchema,
  playerRecordSchema,
  preferencesSchema,
  publicProfileSchema,
  questRatingScoresSchema,
  questifyQuestsSchema,
  questifyRankingSchema,
  questifySeasonsSchema,
  questsAnalyticsSchema,
  readinessSchema,
  readinessSoonSchema,
  reportQueueSchema,
  reportSchema,
  setupReadSchema,
  souvenirListSchema,
  surveyResultsSchema,
  switchesViewSchema,
  teamMapListSchema,
  teamSessionListSchema,
  teamSponsorListSchema,
  templateListSchema,
  templatesAdminListSchema,
  usageOrganizersSchema,
  wordsPageSchema,
  xpTableAdminSchema,
} from "@questify/shared";
import { z } from "zod";

type Lists = readonly (readonly unknown[])[];

/**
 * One address a screen reads. `read` checks the answer against the shape the apps use and gives back the lists the
 * screen shows, none of which may be empty. In `url`, `:trail` and its like stand for the seeded world's ids.
 */
export type Page = Readonly<{ url: string; read: (answer: unknown) => Lists }>;

const page = <T>(url: string, shape: z.ZodType<T>, lists: (answer: T) => Lists): Page => ({
  url,
  read: (answer) => lists(shape.parse(answer)),
});

/** An answer with no shared shape: the lists under these names, each of them rows. */
const rows = (url: string, ...names: readonly string[]): Page =>
  page(
    url,
    z.object(Object.fromEntries(names.map((name) => [name, z.array(z.looseObject({}))]))),
    (answer) => Object.values(answer),
  );

const PLAYER = "/v1/events/:trail";
const TEAM = "/v1/organizers/:najd/events/:trail";
const OPERATOR = "/v1/operator/events/:trail";

/** Who reads which pages: a player, an operator, an organizer's owner and a Questify admin. */
export const PAGES = {
  noura: [
    rows("/v1/me/events", "events"),
    rows("/v1/me/invitations", "invitations"),
    rows("/v1/me/blocks", "blocks"),
    rows("/v1/me/tickets", "tickets"),
    page("/v1/me/event-history", ownEventsSchema, ({ events }) => [events]),
    page("/v1/me/for-you", forYouSchema, ({ events }) => [events]),
    page("/v1/me/notifications", notificationListSchema, ({ items }) => [items]),
    page("/v1/me/achievements", achievementsSchema, ({ achievements }) => [achievements]),
    page("/v1/me/locker", lockerSchema, ({ items }) => [items]),
    page("/v1/me/rewards", levelRewardsSchema, (all) => [all.levels, all.achievements]),
    page("/v1/me/questify-quests", questifyQuestsSchema, (all) => [all.alwaysOn, all.seasonal]),
    page("/v1/me/daily", ownDailySchema, ({ challenge }) => [challenge?.questions ?? []]),
    page("/v1/me/preferences", preferencesSchema, ({ interests }) => [interests]),
    page("/v1/questify/ranking", questifyRankingSchema, (ranking) => [ranking.rows]),
    page("/v1/players/Rakan", publicProfileSchema, (all) => [all.passport, all.achievements]),
    rows(`${PLAYER}/quests`, "categories"),
    rows(`${PLAYER}/ranking`, "rows"),
    rows(`${PLAYER}/shop`, "rewards", "redemptions"),
    rows(`${PLAYER}/held-prizes`, "prizes"),
    rows(`${PLAYER}/activity`, "entries"),
    rows(`${PLAYER}/live`, "polls", "flash", "boosts", "firstBonus"),
    rows(`${PLAYER}/submissions/mine`, "submissions"),
    rows(`${PLAYER}/tickets/mine`, "tickets"),
    page(
      `${PLAYER}/announcements`,
      z.object({ announcements: z.array(memberAnnouncementSchema) }),
      ({ announcements }) => [announcements],
    ),
    page(`${PLAYER}/sessions`, memberSessionListSchema, ({ sessions }) => [sessions]),
    page(`${PLAYER}/maps`, memberMapsSchema, ({ maps }) => maps.map(({ pins }) => pins)),
    page(`${PLAYER}/sponsors`, memberSponsorsSchema, (all) => [all.sponsors, all.tags]),
    page("/v1/events/:stars/recap", eventRecapSchema, ({ souvenirs }) => [souvenirs]),
    rows("/v1/events/:stars/results", "places"),
    rows("/v1/public/events", "events"),
    rows("/v1/public/events/LANTERN/quests", "categories"),
    page("/v1/cities", citiesSchema, ({ cities }) => [cities]),
    page("/v1/interests", interestsSchema, ({ interests }) => [interests]),
    page("/v1/help", helpPublicSchema, ({ articles }) => [articles]),
  ],
  fahad: [
    rows("/v1/me/operator-events", "events"),
    rows(`${OPERATOR}/stations`, "stations"),
    rows(`${OPERATOR}/submissions`, "submissions"),
    rows(`${OPERATOR}/inbox`, "items"),
    rows(`${OPERATOR}/award`, "quests"),
    rows(`${OPERATOR}/devices`, "devices", "quests", "kioskQuests"),
    page(`${OPERATOR}/sessions`, operatorSessionListSchema, ({ sessions }) => [sessions]),
  ],
  owner: [
    rows("/v1/organizers/:najd/members", "members", "invites"),
    rows("/v1/organizers/:najd/events", "events"),
    page("/v1/organizers/:najd/event-templates", templateListSchema, (all) => [all.templates]),
    rows(`${TEAM}/quests`, "categories"),
    rows(`${TEAM}/quest-items`, "items"),
    rows(`${TEAM}/codes`, "codes"),
    rows(`${TEAM}/rewards`, "rewards"),
    rows(`${TEAM}/rank-prizes`, "prizes"),
    rows(`${TEAM}/exclusions`, "exclusions"),
    rows(`${TEAM}/results`, "places"),
    rows(`${TEAM}/players`, "players"),
    rows(`${TEAM}/submissions`, "submissions"),
    rows(`${TEAM}/tickets`, "tickets"),
    rows(`${TEAM}/flags`, "flags"),
    rows(`${TEAM}/awards`, "awards"),
    rows(`${TEAM}/devices`, "devices"),
    rows(`${TEAM}/community-goals`, "goals"),
    rows(`${TEAM}/boosts`, "boosts"),
    rows(`${TEAM}/operators`, "operators", "invites"),
    rows(`${TEAM}/quests/:tune/votes`, "options"),
    page(`${TEAM}/quests/:survey/survey`, surveyResultsSchema, ({ questions }) => [questions]),
    page(`${TEAM}/quest-ratings`, questRatingScoresSchema, ({ scores }) => [scores]),
    page(`${TEAM}/operators/activity`, operatorActivitySchema, (all) => [
      all.recent,
      all.briefings,
    ]),
    page(`${TEAM}/announcements`, announcementPageSchema, (all) => [all.announcements]),
    page(`${TEAM}/history`, eventHistorySchema, ({ entries }) => [entries]),
    page(`${TEAM}/change-sets`, changeSetListSchema, ({ changeSets }) => [changeSets]),
    page(`${TEAM}/setup`, setupReadSchema, ({ setup }) => [setup.steps]),
    page(`${TEAM}/features`, eventLayersSchema, ({ features }) => [features]),
    page(`${TEAM}/readiness`, readinessSchema, ({ items }) => [items]),
    page(`${TEAM}/souvenirs`, souvenirListSchema, (souvenirs) => [souvenirs.rules]),
    page(`${TEAM}/sessions`, teamSessionListSchema, ({ sessions }) => [sessions]),
    page(`${TEAM}/maps`, teamMapListSchema, ({ maps }) => maps.map(({ pins }) => pins)),
    page(`${TEAM}/sponsors`, teamSponsorListSchema, ({ sponsors }) => [sponsors]),
    page(`${TEAM}/analytics/participation`, participationSchema, ({ series }) => [series]),
    page(`${TEAM}/analytics/quests`, questsAnalyticsSchema, (all) => [all.categories]),
    page(`${TEAM}/analytics/economy`, economySchema, ({ rewards }) => [rewards]),
    page("/v1/organizers/:najd/events/:stars/report", reportSchema, (all) => [
      all.quests,
      all.rewards,
    ]),
    page(
      "/v1/organizers/:najd/events/:oldTown/invitation-campaigns",
      invitationCampaignsSchema,
      ({ campaigns }) => [campaigns],
    ),
  ],
  admin: [
    page("/v1/admin/overview", consoleOverviewSchema, (all) => [all.live, all.soon, all.activity]),
    page("/v1/admin/activity", adminLogSchema, ({ entries }) => [entries]),
    rows("/v1/admin/activation-requests", "requests"),
    rows("/v1/admin/organizers", "organizers"),
    rows("/v1/admin/tickets", "tickets"),
    page("/v1/admin/reports", reportQueueSchema, ({ targets }) => [targets]),
    page("/v1/admin/flags", flagsAnswerSchema, ({ events }) => [events]),
    page("/v1/admin/readiness", readinessSoonSchema, ({ events }) => [events]),
    page("/v1/admin/feature-requests", consoleFeatureRequestsSchema, (all) => [all.requests]),
    page("/v1/admin/invitation-campaigns", adminInvitationQueueSchema, (all) => [all.campaigns]),
    page("/v1/admin/group-pushes", groupPushListSchema, ({ pushes }) => [pushes]),
    page("/v1/admin/players/:nouraId", playerRecordSchema, (all) => [all.events, all.achievements]),
    page("/v1/admin/players/:nouraId/marketing-consent", consentHistorySchema, (all) => [
      all.history,
    ]),
    page("/v1/admin/questify", adminQuestifySchema, (all) => [all.alwaysOn, all.campaigns]),
    page("/v1/admin/questify/seasons", questifySeasonsSchema, ({ seasons }) => [seasons]),
    page("/v1/admin/daily/questions", adminDailyQuestionsSchema, (all) => [all.questions]),
    page("/v1/admin/catalog/items", itemsAdminListSchema, ({ items }) => [items]),
    page("/v1/admin/catalog/achievements", achievementsAdminListSchema, (all) => [
      all.achievements,
    ]),
    page("/v1/admin/catalog/templates", templatesAdminListSchema, (all) => [all.templates]),
    page("/v1/admin/catalog/xp-table", xpTableAdminSchema, ({ levels }) => [levels]),
    page("/v1/admin/help", helpAdminListSchema, ({ articles }) => [articles]),
    page("/v1/admin/legal", legalAdminListSchema, ({ documents }) => [documents]),
    page("/v1/admin/message-templates", messageTemplateAdminListSchema, (all) => [all.templates]),
    page("/v1/admin/switches", switchesViewSchema, (all) => [all.features, all.tuning]),
    page("/v1/admin/translations", matrixSchema, (matrix) => [matrix.rows]),
    page("/v1/admin/admins", adminAccountsSchema, ({ admins }) => [admins]),
    page("/v1/admin/usage", usageOrganizersSchema, ({ organizers }) => [organizers]),
    page("/v1/admin/feature-usage", featureUsagePageSchema, ({ organizers }) => [organizers]),
    page("/v1/admin/health", healthViewSchema, ({ tiles }) => [tiles]),
    page("/v1/admin/words", wordsPageSchema, ({ words }) => [words]),
    page("/v1/admin/name-allow", allowPageSchema, ({ words }) => [words]),
  ],
} as const satisfies Record<string, readonly Page[]>;

export type Reader = keyof typeof PAGES;

const isBlank = (text: unknown): boolean =>
  text === null || text === "" || (Array.isArray(text) && text.length === 0);

/** `ar` beside `en`, and `nameAr` beside `nameEn`. */
const ARABIC_KEY = /^ar$|Ar$/;
const EASTERN_DIGIT = /[٠-٩]/;

/** Every place in an answer where a text exists in one language only, or its Arabic counts in Eastern digits. */
export function textGaps(answer: unknown, path = ""): string[] {
  if (typeof answer !== "object" || answer === null) return [];
  const sides = answer as Readonly<Record<string, unknown>>;
  return Object.entries(sides).flatMap(([key, value]) => {
    const other = ARABIC_KEY.test(key)
      ? sides[key.replace(/ar$/i, (end) => (end === "ar" ? "en" : "En"))]
      : undefined;
    if (other === undefined) return textGaps(value, `${path}.${key}`);
    const whole = isBlank(value) === isBlank(other) && !EASTERN_DIGIT.test(JSON.stringify(value));
    return whole ? [] : [`${path}.${key}: ${JSON.stringify([value, other])}`];
  });
}
