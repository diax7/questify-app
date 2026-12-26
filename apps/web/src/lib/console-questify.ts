import {
  asWritten,
  INTERESTS_METRIC,
  QUESTIFY_METRICS,
  adminQuestifySchema,
  campaignBodySchema,
  formatLocalDate,
  formatNumber,
  questBodySchema,
  questPatchSchema,
  toLocalInput,
  type AdminCampaign,
  type AdminQuest,
  type AdminQuestify,
  type CampaignBody,
  type Language,
  type MessageKey,
  type QuestBody,
  type QuestPatch,
  type QuestifyMetric,
} from "@questify/shared";
import { TAB_ART } from "#src/lib/art-meaning.ts";
import type { WebArtName } from "#src/lib/art-names.ts";
import { translatorFor } from "#src/lib/language.ts";
import { SAUDI_ZONE } from "#src/lib/saudi-time.ts";
import { errorCodeOf } from "#src/lib/sign-in-errors.ts";

export const QUESTIFY_API = "/v1/admin/questify";

const SAUDI_OFFSET = "+03:00";

/** The page's answer; undefined when it is not the expected shape. */
export function readAdminQuestify(body: unknown): AdminQuestify | undefined {
  const parsed = adminQuestifySchema.safeParse(body);
  return parsed.success ? parsed.data : undefined;
}

/** A campaign as the form holds it: the window as the wall clock in Saudi time (what a date-time field shows). */
export type CampaignDraft = Readonly<{
  nameAr: string;
  nameEn: string;
  startsAt: string;
  endsAt: string;
}>;

export const BLANK_CAMPAIGN: CampaignDraft = { nameAr: "", nameEn: "", startsAt: "", endsAt: "" };

export const campaignDraftOf = ({ name, startsAt, endsAt }: AdminCampaign): CampaignDraft => {
  const { ar, en } = asWritten(name);
  return { nameAr: ar, nameEn: en, startsAt: saudiLocal(startsAt), endsAt: saudiLocal(endsAt) };
};

/** A quest as the form holds it; the numbers stay as typed until they are checked. */
export type QuestDraft = Readonly<{
  titleAr: string;
  titleEn: string;
  metric: QuestBody["metric"];
  target: string;
  xp: string;
  position: string;
  status: QuestBody["status"];
}>;

export const BLANK_QUEST: QuestDraft = {
  titleAr: "",
  titleEn: "",
  metric: "events",
  target: "",
  xp: "",
  position: "1",
  status: "draft",
};

export const questDraftOf = (quest: AdminQuest): QuestDraft => ({
  titleAr: asWritten(quest.title).ar,
  titleEn: asWritten(quest.title).en,
  metric: quest.metric,
  target: String(quest.target),
  xp: String(quest.xp),
  position: String(quest.position),
  // A retired quest has no form; the others are saved as a draft or active.
  status: quest.status === "active" ? "active" : "draft",
});

/** The fields of the two forms; a name or a title has one for each language. */
export type QuestifyField =
  | "ar"
  | "en"
  | "startsAt"
  | "endsAt"
  | "metric"
  | "target"
  | "xp"
  | "position";

export type Checked<T> =
  | Readonly<{ ok: true; body: T }>
  /** Every field that is wrong, so all of them are marked at once. */
  | Readonly<{ ok: false; fields: readonly QuestifyField[] }>;

/** What each wrong field says under itself. */
const INVALID_KEYS: Readonly<Record<QuestifyField, MessageKey>> = {
  ar: "console.questify.invalid.label",
  en: "console.questify.invalid.label",
  startsAt: "console.questify.invalid.startsAt",
  endsAt: "console.questify.invalid.endsAt",
  metric: "console.questify.invalid.metric",
  target: "console.questify.invalid.target",
  xp: "console.questify.invalid.xp",
  position: "console.questify.invalid.position",
};
export const invalidKey = (field: QuestifyField): MessageKey => INVALID_KEYS[field];

const isField = (name: unknown): name is QuestifyField =>
  typeof name === "string" && Object.hasOwn(INVALID_KEYS, name);

/** The fields a check found wrong: `["title", "ar"]` is the Arabic one, `["target"]` the target. */
function wrongFields(issues: readonly Readonly<{ path: readonly PropertyKey[] }>[]) {
  const names = issues.map(({ path }) => path.findLast(isField));
  return { ok: false, fields: [...new Set(names.filter(isField))] } as const;
}

/** A wall-clock time in Saudi time as the instant the API takes: seconds added, the +03:00 offset sent. */
const instantOf = (local: string): string =>
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local) ? `${local}:00${SAUDI_OFFSET}` : local;

/** Checks a campaign form with the schema the API uses, before anything is sent. */
export function campaignBodyOf(draft: CampaignDraft): Checked<CampaignBody> {
  const parsed = campaignBodySchema.safeParse({
    name: { ar: draft.nameAr, en: draft.nameEn },
    startsAt: instantOf(draft.startsAt),
    endsAt: instantOf(draft.endsAt),
  });
  if (!parsed.success) {
    return wrongFields(parsed.error.issues);
  }
  const { startsAt, endsAt } = parsed.data;
  return Date.parse(endsAt) <= Date.parse(startsAt)
    ? { ok: false, fields: ["endsAt"] }
    : { ok: true, body: parsed.data };
}

/** A whole number as it is typed; `NaN` for anything else. */
export const wholeIn = (typed: string): number =>
  /^\d{1,5}$/.test(typed.trim()) ? Number(typed) : Number.NaN;

const questFields = (draft: QuestDraft) => ({
  metric: draft.metric,
  target: wholeIn(draft.target),
  title: { ar: draft.titleAr, en: draft.titleEn },
  xp: wholeIn(draft.xp),
  position: wholeIn(draft.position),
  status: draft.status,
});

/** What a quest may count: "set your interests" has no date to place in a window, so never in a campaign (ADR-320). */
export const metricsFor = (campaignId: string | null): readonly QuestifyMetric[] =>
  campaignId === null
    ? QUESTIFY_METRICS
    : QUESTIFY_METRICS.filter((metric) => metric !== INTERESTS_METRIC);

const METRIC_KEYS: Readonly<Record<QuestifyMetric, MessageKey>> = {
  events: "console.questify.metric.events",
  cities: "console.questify.metric.cities",
  quests: "console.questify.metric.quests",
  interests_set: "console.questify.metric.interestsSet",
};
/** The words for what a quest counts. */
export const metricKey = (metric: QuestifyMetric): MessageKey => METRIC_KEYS[metric];

/** A quest's picture by what it counts: the place in the app where that is done. */
export const METRIC_ART: Readonly<Record<QuestifyMetric, WebArtName>> = {
  events: TAB_ART.event,
  cities: TAB_ART.map,
  quests: TAB_ART.quests,
  interests_set: TAB_ART.explore,
};

const GOAL_KEYS: Readonly<Record<Exclude<QuestifyMetric, "interests_set">, MessageKey>> = {
  events: "hq.questify.events",
  cities: "hq.questify.cities",
  quests: "hq.questify.quests",
};
/** What it takes to finish a quest, in a few words: "Events: 6". */
export function goalOf(
  { metric, target }: Pick<AdminQuest, "metric" | "target">,
  language: Language,
): string {
  const t = translatorFor(language);
  return metric === INTERESTS_METRIC
    ? t(METRIC_KEYS[metric])
    : t(GOAL_KEYS[metric], { count: formatNumber(target, language) });
}

/** Whether the target is fixed by the metric: "set your interests" is met or not, so its target is 1. */
export const targetFixed = (draft: QuestDraft): boolean => draft.metric === INTERESTS_METRIC;

/** The draft with another metric; "set your interests" sets its only target. */
export const withMetric = (draft: QuestDraft, metric: QuestifyMetric): QuestDraft =>
  metric === INTERESTS_METRIC ? { ...draft, metric, target: "1" } : { ...draft, metric };

/**
 * Whether saving this draft as "set your interests" adds a second one beside a quest not retired: each pays once, so
 * every player who already chose interests would be paid again.
 */
export const secondInterestsQuest = (
  view: AdminQuestify | null,
  draft: QuestDraft,
  id: string | null,
): boolean =>
  draft.metric === INTERESTS_METRIC &&
  (view?.alwaysOn ?? []).some(
    (quest) => quest.metric === INTERESTS_METRIC && quest.status !== "retired" && quest.id !== id,
  );

/** Checks a new quest's form (its campaign, or none for an always-on quest, is chosen when it is created). */
export function questBodyOf(draft: QuestDraft, campaignId: string | null): Checked<QuestBody> {
  const parsed = questBodySchema.safeParse({ ...questFields(draft), campaignId });
  return parsed.success ? { ok: true, body: parsed.data } : wrongFields(parsed.error.issues);
}

/** Checks an edited quest's form: its campaign never moves, so it is not part of the body. */
export function questPatchOf(draft: QuestDraft): Checked<QuestPatch> {
  const parsed = questPatchSchema.safeParse(questFields(draft));
  return parsed.success ? { ok: true, body: parsed.data } : wrongFields(parsed.error.issues);
}

/** What a refusal says, and the field of the form it is about when it is about one. */
type Refusal = Readonly<{ key: MessageKey; field?: QuestifyField }>;

const CONFLICTS: Readonly<Record<string, Refusal>> = {
  retired: { key: "console.questify.conflict.retired" },
  start_passed: { key: "console.questify.conflict.startPassed", field: "startsAt" },
  started: { key: "console.questify.conflict.started" },
  ends_earlier: { key: "console.questify.conflict.endsEarlier", field: "endsAt" },
  ended: { key: "console.questify.conflict.ended" },
  frozen: { key: "console.questify.conflict.frozen" },
  too_many: { key: "console.questify.conflict.tooMany" },
  campaign_closed: { key: "console.questify.conflict.campaignClosed" },
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** The API's names for the fields that have two languages: which of them is wrong it does not say. */
const BOTH_LANGUAGES: readonly unknown[] = ["name", "title"];

/**
 * The words for the API's Questify refusals: a 409 `questify_conflict {reason}` and a 422 `invalid_questify {field}`,
 * with the field of the form it is about when there is one. Any other answer is undefined, so the caller can show the
 * API's own message.
 */
export function refusalOf(body: unknown): Refusal | undefined {
  const details = isRecord(body) && isRecord(body["details"]) ? body["details"] : {};
  const code = errorCodeOf(body);
  if (code === "questify_conflict") {
    return CONFLICTS[String(details["reason"])] ?? { key: "console.questify.conflict.other" };
  }
  if (code !== "invalid_questify") {
    return undefined;
  }
  const field = details["field"];
  if (isField(field)) {
    return { key: invalidKey(field), field };
  }
  return {
    key: BOTH_LANGUAGES.includes(field)
      ? "console.questify.invalid.label"
      : "console.questify.invalid.other",
  };
}

/**
 * Where a campaign stands: a draft nobody sees, one that waits for its start, one players have now, or one that is over
 * for them, because its time is up or because it was retired for good.
 */
export type CampaignPhase = "draft" | "upcoming" | "running" | "ended" | "retired";

export function phaseOf(
  { status, startsAt, endsAt }: Pick<AdminCampaign, "status" | "startsAt" | "endsAt">,
  now: number,
): CampaignPhase {
  if (status !== "published") {
    return status;
  }
  if (Date.parse(endsAt) <= now) {
    return "ended";
  }
  return Date.parse(startsAt) > now ? "upcoming" : "running";
}

/** The campaigns players have now come first, then what starts next, then the drafts; each by its start. */
const PHASES: readonly CampaignPhase[] = ["running", "upcoming", "draft"];

export type Campaign = AdminQuestify["campaigns"][number];

const isOver = (campaign: Campaign, now: number): boolean =>
  !PHASES.includes(phaseOf(campaign, now));
const isRetired = ({ status }: AdminQuest): boolean => status === "retired";

/** What stands on the page's first tab: everything players have, will have, or that is still being written. */
export function currentOf({ alwaysOn, campaigns }: AdminQuestify, now: number): AdminQuestify {
  const place = (campaign: Campaign) => PHASES.indexOf(phaseOf(campaign, now));
  return {
    alwaysOn: alwaysOn.filter((quest) => !isRetired(quest)),
    campaigns: campaigns
      .filter((campaign) => !isOver(campaign, now))
      .toSorted((a, b) => place(a) - place(b) || Date.parse(a.startsAt) - Date.parse(b.startsAt))
      .map((campaign) => ({
        ...campaign,
        quests: campaign.quests.filter((quest) => !isRetired(quest)),
      })),
  };
}

/** A quest that was retired, and the campaign it belongs to when that still goes on. */
export type Stopped = Readonly<{ quest: AdminQuest; campaign: Campaign | null }>;

/** What is over: the campaigns whose time is up or that were retired, the latest first, and the other retired quests. */
export function pastOf(
  { alwaysOn, campaigns }: AdminQuestify,
  now: number,
): Readonly<{ campaigns: readonly Campaign[]; quests: readonly Stopped[] }> {
  const still = campaigns.filter((campaign) => !isOver(campaign, now));
  const quests = [
    ...alwaysOn.map((quest) => ({ quest, campaign: null })),
    ...still.flatMap((campaign) => campaign.quests.map((quest) => ({ quest, campaign }))),
  ];
  return {
    campaigns: campaigns
      .filter((campaign) => isOver(campaign, now))
      .toSorted((a, b) => Date.parse(b.endsAt) - Date.parse(a.endsAt)),
    quests: quests.filter(({ quest }) => isRetired(quest)),
  };
}

/** A quest is added while nobody can have played for it yet: later it would pay for what was done before. */
export const takesQuests = (campaign: Campaign | null, now: number): boolean =>
  campaign === null ||
  (Date.parse(campaign.endsAt) > now && ["draft", "upcoming"].includes(phaseOf(campaign, now)));

/** Whether a quest can pay already, so what it counts and its target stay as they are. */
export const isFixed = (quest: AdminQuest | null, campaign: Campaign | null): boolean =>
  quest !== null &&
  (campaign === null ? quest.status === "active" : campaign.status === "published");

/** Whether saving this draft shows the quest to players from now on (or from its campaign's start), for good. */
export const goesLive = (
  draft: QuestDraft,
  quest: AdminQuest | null,
  campaign: Campaign | null,
): boolean =>
  draft.status === "active" &&
  quest?.status !== "active" &&
  (campaign === null || campaign.status === "published");

/** A new quest: after the last one of its list, and in a campaign shown once that is published. */
export function newQuestDraft(quests: readonly AdminQuest[], inCampaign: boolean): QuestDraft {
  const last = Math.max(0, ...quests.map(({ position }) => position));
  return {
    ...BLANK_QUEST,
    position: String(Math.min(1000, last + 1)),
    status: inCampaign ? "active" : "draft",
  };
}

/** What the address of the page's drawer says for a new quest: in this campaign, or among those that are always there. */
export const newQuestIn = (campaignId: string | null): string =>
  campaignId === null ? "new" : `new.${campaignId}`;

/** What a drawer of the page is about; a quest that is `null` is a new one. */
export type Opened =
  | Readonly<{ kind: "campaign"; campaign: Campaign }>
  | Readonly<{ kind: "quest"; quest: AdminQuest | null; campaign: Campaign | null }>;

/** What a quest says, without how many finished it: that grows by itself. */
const saidOf = ({ finished: _finished, ...quest }: AdminQuest) => quest;

/** A quest as it stands in an answer, to see whether somebody has changed it since the last one. */
export function questIn({ alwaysOn, campaigns }: AdminQuestify, id: string) {
  const all = [...alwaysOn, ...campaigns.flatMap(({ quests }) => quests)];
  const quest = all.find((one) => one.id === id);
  return quest && saidOf(quest);
}

/** The same for a campaign with all its quests. */
export function campaignIn({ campaigns }: AdminQuestify, id: string) {
  const campaign = campaigns.find((one) => one.id === id);
  return campaign && { ...campaign, quests: campaign.quests.map(saidOf) };
}

/** What a campaign's own form holds, and what decides whom a change in it reaches: where it stands and when it runs. */
export function standingIn(view: AdminQuestify, id: string) {
  const { name, status, startsAt, endsAt } = campaignIn(view, id) ?? {};
  return { name, status, startsAt, endsAt };
}

type Place = Readonly<{ campaign: Campaign | null; quests: readonly AdminQuest[] }>;

function openedIn({ campaign, quests }: Place, address: string, now: number): Opened | null {
  const quest = quests.find(({ id }) => id === address);
  if (quest !== undefined) {
    return { kind: "quest", quest, campaign };
  }
  if (campaign !== null && campaign.id === address) {
    return { kind: "campaign", campaign };
  }
  const adds = address === newQuestIn(campaign?.id ?? null) && takesQuests(campaign, now);
  return adds ? { kind: "quest", quest: null, campaign } : null;
}

/** What the address opens among what can still be changed; null for what is over, or not there (any more). */
export function openedBy(view: AdminQuestify, address: string, now: number): Opened | null {
  const { alwaysOn, campaigns } = currentOf(view, now);
  const places: readonly Place[] = [
    { campaign: null, quests: alwaysOn },
    ...campaigns.map((campaign) => ({ campaign, quests: campaign.quests })),
  ];
  const opened = places.map((place) => openedIn(place, address, now));
  return opened.find((one) => one !== null) ?? null;
}

/** An instant as the forms hold it: the wall clock in Saudi time; empty for what is none. */
export const saudiLocal = (iso: string): string =>
  Number.isNaN(Date.parse(iso)) ? "" : toLocalInput(new Date(iso), SAUDI_ZONE);

const partsOf = (local: string): Readonly<{ date: string; time: string }> => {
  const [date = "", time = ""] = local.split("T");
  return { date, time };
};

/** A wall-clock time for people: "26 Oct 2026 09:00" (Western digits). The page says once that it is Saudi time. */
export function stampOf(local: string, language: Language): string {
  const { date, time } = partsOf(local);
  return `${formatLocalDate(date, language)} ${time}`;
}

/** The same without its year, where the page says that beside it: "26 Oct 09:00". */
export function momentOf(local: string, language: Language): string {
  const { date, time } = partsOf(local);
  const day = new Intl.DateTimeFormat(language === "ar" ? "ar-u-ca-gregory-nu-latn" : "en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
  });
  return `${day.format(new Date(`${date}T00:00:00Z`))} ${time}`;
}

/** A moment in Saudi time for people. */
export const saudiStamp = (iso: string, language: Language): string =>
  stampOf(saudiLocal(iso), language);
