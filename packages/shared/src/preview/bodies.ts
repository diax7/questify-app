import type { ComposedConfig } from "#src/config/compose";
import { readEventTerms } from "#src/config/terms-input";
import { readEventTexts } from "#src/config/texts";
import { parseComposedConfig } from "#src/config/validate";
import { readBranding } from "#src/design/accents";
import { eventImagePath } from "#src/images/paths";
import { composedLayoutOf, readEventLayout } from "#src/layout/layout";
import { scoresHidden } from "#src/layout/looks";
import { EMPTY_EQUIPMENT } from "#src/players/items";
import { cardBody } from "#src/preview/card";
import { goalBody } from "#src/preview/goal";
import { homeBody } from "#src/preview/home";
import type { PreviewAnswers } from "#src/preview/messages";
import { mapsBody, sessionsBody, sponsorsBody } from "#src/preview/places";
import { playBodies } from "#src/preview/plays";
import { playerQuests, type PlayerQuests } from "#src/preview/quests";
import { rankingBody, SAMPLE_PLAYER } from "#src/preview/ranking";
import { activityBody, recapBody } from "#src/preview/record";
import { momentOf, sampleOf, textOf, type PreviewStanding, type Sample } from "#src/preview/sample";
import { shopBody } from "#src/preview/shop";
import type { PreviewTeam } from "#src/preview/team";
import { officialRules } from "#src/results/rules";

/**
 * Everything the player app asks for while it shows an event, answered from what the event's own team already reads and
 * the draft on their screen (FR-1022). The frame it goes to has no session and can call nothing, so these are the only
 * words it ever hears. Every body is put together field by field: a quest's code, a quiz's right answers and a note for
 * the desk are never in one, whatever the team's answers hold (`bodies.test.ts`).
 */

/** The platform's configuration with this event's switches and the draft's look over it; undefined when it cannot be read. */
function eventConfig(team: PreviewTeam): ComposedConfig | undefined {
  const read = parseComposedConfig(team.config);
  if (!read.ok) return undefined;
  const { config } = read;
  const own = new Map(team.features.map(({ key, state }) => [key, state === "on"]));
  const { look } = team;
  return {
    ...config,
    features: Object.fromEntries(
      Object.entries(config.features).map(([key, feature]) => [
        key,
        { ...feature, enabled: own.get(key) ?? feature.enabled },
      ]),
    ),
    branding: readBranding(look.branding),
    terms: readEventTerms(look.terms),
    texts: readEventTexts(look.texts),
    layout: composedLayoutOf(readEventLayout(look.layout)),
    maintenance: null,
  };
}

/** The sample player's own profile. Nothing is left to ask of them: no document, no email, no consent. */
const meBody = () => ({
  id: SAMPLE_PLAYER.id,
  username: SAMPLE_PLAYER.username,
  avatar: SAMPLE_PLAYER.avatar,
  equipment: EMPTY_EQUIPMENT,
  usernameChange: { allowed: false, nextChangeAt: null, days: 30 },
  legal: { toAccept: [], guidelinesAccepted: true },
  identifiers: { phone: null, email: "player@example.com" },
  dailyStreak: null,
  marketing: { asked: true, canOptIn: false },
  help: { unread: 0 },
  notifications: { unread: 0 },
});

const myEventsBody = ({ event }: PreviewTeam, sample: Sample) => ({
  events: [
    {
      id: event.id,
      joinCode: event.joinCode,
      name: textOf(event.name),
      kind: event.kind,
      statusNow: sample.statusNow,
      status: "active",
      timezone: event.timezone,
      startsAt: sample.at(event.startsAt),
      endsAt: sample.at(event.endsAt),
    },
  ],
});

/** What the list of quests says about the event itself. */
const questsEvent = ({ event }: PreviewTeam, sample: Sample) => ({
  statusNow: sample.statusNow,
  timezone: event.timezone,
  rehearsal: false,
  startsAt: sample.at(event.startsAt),
  endsAt: sample.at(event.endsAt),
});

/** One announcement from the event itself, so the block that holds them can be seen in its place on Home. */
const announcementsBody = ({ event }: PreviewTeam, sample: Sample) => ({
  announcements:
    sample.standing === "before"
      ? []
      : [
          {
            id: event.id,
            title: { ar: "أهلًا بكم", en: "Welcome" },
            body: {
              ar: event.name.ar ?? event.name.en ?? "",
              en: event.name.en ?? event.name.ar ?? "",
            },
            sentAt: sample.at(event.startsAt),
          },
        ],
});

const liveBody = (community: ReturnType<typeof goalBody>, sample: Sample) => ({
  polls: [],
  closed: [],
  community,
  flash: [],
  boosts: [],
  firstBonus: [],
  cheers: null,
  serverNow: momentOf(sample),
});

/** The event's official rules, written by the function the server writes them with; an event may have none. */
function rulesBody({ event, rankPrizes, rules }: PreviewTeam, sample: Sample): PreviewAnswers {
  if (rules === undefined) return {};
  const official = officialRules({
    rankPrizes: rankPrizes.length > 0,
    prizes: rankPrizes,
    organizer: rules.organizer,
    endsAt: new Date(sample.at(event.endsAt)),
    timezone: event.timezone,
    // The owner sets the last day to collect when they reveal the winners.
    claimUntil: null,
    text: rules.text,
  });
  return official === null ? {} : { rules: { rules: official } };
}

/** What the player sent in themselves: nothing yet, so a quest that asks for an answer is open to write one. */
const NOTHING_SENT = { submissions: [], pendingPoints: 0, photoWall: false };

/** The part of the answers that stands on the event's own switches: a closed screen has no answer, as on the server. */
function switchedBodies(
  team: PreviewTeam,
  sample: Sample,
  quests: PlayerQuests,
  on: (feature: string) => boolean,
): PreviewAnswers {
  const ranking = rankingBody(sample, quests, {
    scores: !scoresHidden(team.look.layout.looks),
    today: false,
  });
  const shop =
    team.shop === null
      ? null
      : shopBody(team.event, team.shop, team.rewards, { sample, balance: quests.score });
  return {
    ...(on("ranking") ? { ranking } : {}),
    ...(on("shop") && shop !== null
      ? { shop, "held-prizes": { desk: shop.shop.desk, prizes: [] } }
      : {}),
    ...(on("maps") ? { maps: mapsBody(team.maps, quests.quests) } : {}),
    ...(on("agenda") ? { sessions: sessionsBody(team.sessions, quests.quests, sample) } : {}),
  };
}

/**
 * The pictures' links at the event's image door, null where there is none to be had. One that is missing is still on its
 * way: the dashboard asks for a link only once an answer names its picture.
 */
const picturesBody = (eventId: string, pictures: PreviewTeam["pictures"]) =>
  Object.fromEntries(
    Object.entries(pictures).map(([imageId, picture]) => [
      eventImagePath(eventId, imageId),
      picture && { url: picture.url, expiresAt: picture.expiresAt },
    ]),
  );

/**
 * The player's answers by their address, or undefined while the platform's own configuration cannot be read (nothing can be
 * drawn without it). `now` is the dashboard's clock; the phone's stands at the moment of the `standing`.
 */
export function previewBodies(
  team: PreviewTeam,
  standing: PreviewStanding,
  now: Date,
): PreviewAnswers | undefined {
  const config = eventConfig(team);
  if (config === undefined) return undefined;
  const on = (feature: string) => config.features[feature]?.enabled === true;
  const sample = sampleOf(team.event, standing, now);
  const quests = playerQuests(team.categories, on, sample);
  const { id, joinCode } = team.event;
  const event: PreviewAnswers = {
    config,
    home: homeBody(team, sample, quests, on),
    quests: {
      event: questsEvent(team, sample),
      upNextId: quests.next?.id ?? null,
      categories: quests.categories,
    },
    live: liveBody(on("community") ? goalBody(team.goal, sample) : null, sample),
    announcements: announcementsBody(team, sample),
    activity: activityBody(team.event, sample, quests),
    "submissions/mine": NOTHING_SENT,
    ...(sample.statusNow === "ended"
      ? { recap: recapBody(team.event, sample, quests, on("ranking")) }
      : {}),
    sponsors: sponsorsBody(team.sponsors),
    ...rulesBody(team, sample),
    ...switchedBodies(team, sample, quests, on),
  };
  return {
    "/v1/config": team.config,
    "/v1/translations": team.translations,
    "/v1/me": meBody(),
    "/v1/me/events": myEventsBody(team, sample),
    [`/v1/public/events/${encodeURIComponent(joinCode)}`]: cardBody(team, sample, on),
    ...Object.fromEntries(
      Object.entries(event).map(([part, body]) => [`/v1/events/${id}/${part}`, body]),
    ),
    ...playBodies(team.categories, on, sample),
    ...picturesBody(id, team.pictures),
  };
}
