import {
  readBranding,
  readEventLayout,
  readEventTerms,
  readEventTexts,
  type EventLayers,
  type PreviewLook,
  type PreviewTeam,
} from "@questify/shared";
import { readEventLayers } from "#src/lib/event-layers.ts";
import { readEvent, type EventView } from "#src/lib/events.ts";
import { isRecord } from "#src/lib/is-record.ts";
import type { PostResult } from "#src/lib/post-json.ts";
import type { Membership } from "#src/lib/staff-api.ts";
import { settingsOf } from "#src/lib/streak.ts";

/** What the live phone needs before it can draw anything: the event with its quests and rewards, and the platform's own two. */
export const FIRST_READS = ["", "/quests", "/rewards", "/features"] as const;
export const OPEN_READS = ["/v1/config", "/v1/translations"] as const;
/** Who is signed in and for whom they work: of an event's own reads, none names its organizer. */
const WHO_READ = "/v1/staff/me";
/** What only fills a part of it, and may come a moment later or not at all. */
export const LATER_READS = [
  "/sponsors",
  "/maps",
  "/sessions",
  "/streak",
  "/rank-prizes",
  WHO_READ,
] as const;

/** An event as its team's pages read it, for the phone and for the forms beside it. */
export type PhoneSource = Readonly<{
  event: EventView;
  layers: EventLayers;
  team: PreviewTeam;
}>;

/** The look the event has now, with Questify's own where it chose none. */
export const lookOfEvent = (event: EventView): PreviewLook => ({
  branding: readBranding(event.branding),
  terms: readEventTerms(event.terms),
  texts: readEventTexts(event.texts),
  layout: readEventLayout(event.layout),
});

type Answers = Readonly<Record<string, PostResult | undefined>>;

const bodyOf = (result: PostResult | undefined): unknown =>
  result?.ok === true ? result.body : undefined;

/** One named part of an answer. Its shape is the server's own word: these are the reads of this event's team pages. */
function partOf<Part>(result: PostResult | undefined, name: string): Part | undefined {
  const body = bodyOf(result);
  return isRecord(body) ? (body[name] as Part | undefined) : undefined;
}

function listOf<Item>(result: PostResult | undefined, name: string): readonly Item[] | undefined {
  const list = partOf<unknown>(result, name);
  return Array.isArray(list) ? (list as readonly Item[]) : undefined;
}

/** The answers that go on to the phone as they came; undefined when one of them is missing. */
function passedOn(answers: Answers) {
  const [config, translations] = OPEN_READS.map((path) => bodyOf(answers[path]));
  const categories = listOf<PreviewTeam["categories"][number]>(answers["/quests"], "categories");
  const rewards = listOf<PreviewTeam["rewards"][number]>(answers["/rewards"], "rewards");
  if (config === undefined || translations === undefined) return undefined;
  if (categories === undefined || rewards === undefined) return undefined;
  const shop = partOf<NonNullable<PreviewTeam["shop"]>>(answers["/rewards"], "shop") ?? null;
  return { config, translations, categories, rewards, shop };
}

/** What the second round brings. */
const NOT_YET = {
  rankPrizes: [],
  streak: null,
  sponsors: [],
  maps: [],
  sessions: [],
  pictures: {},
} as const;

/** The prizes of the ranking, which go to nobody while their switch is off. */
const rankPrizesOf = (answer: PostResult | undefined) =>
  partOf<boolean>(answer, "rankPrizes") === true
    ? listOf<PreviewTeam["rankPrizes"][number]>(answer, "prizes")
    : undefined;

type Rules = NonNullable<PreviewTeam["rules"]>;

/** What the official rules are written from. `api` is the event's own address, which holds its organizer's id. */
function rulesOf(answers: Answers, api: string): Rules | undefined {
  const memberships = listOf<Membership>(answers[WHO_READ], "memberships") ?? [];
  const here = memberships.find(({ organizerId }) => api.includes(`/${organizerId}/`));
  const text = partOf<Rules["text"]>(answers["/rank-prizes"], "rules");
  return here && text && { organizer: here.organizerName, text };
}

/** The first round of answers, by the address after the event's own, as one source; undefined when one of them is missing. */
export function firstSource(answers: Answers): PhoneSource | undefined {
  const event = readEvent(bodyOf(answers[""]));
  const layers = readEventLayers(bodyOf(answers["/features"]));
  const parts = passedOn(answers);
  if (event === undefined || layers === undefined || parts === undefined) return undefined;
  const { features } = layers;
  return {
    event,
    layers,
    team: { ...NOT_YET, ...parts, event, features, look: lookOfEvent(event) },
  };
}

/** The same source with the parts that came later; one that did not come leaves its place on the phone empty. */
export function withLater(source: PhoneSource, answers: Answers, api: string): PhoneSource {
  const { team } = source;
  return {
    ...source,
    team: {
      ...team,
      sponsors: listOf(answers["/sponsors"], "sponsors") ?? team.sponsors,
      maps: listOf(answers["/maps"], "maps") ?? team.maps,
      sessions: listOf(answers["/sessions"], "sessions") ?? team.sessions,
      streak: settingsOf(bodyOf(answers["/streak"])) ?? team.streak,
      rankPrizes: rankPrizesOf(answers["/rank-prizes"]) ?? team.rankPrizes,
      rules: rulesOf(answers, api) ?? team.rules,
    },
  };
}
