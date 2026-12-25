import {
  formatNumber,
  joinList,
  type AdminQuest,
  type Language,
  type MessageKey,
} from "@questify/shared";
import { nameSteps, type Becoming, type Step } from "#src/lib/console-becoming.ts";
import { textIn } from "#src/lib/console-daily.ts";
import {
  campaignDraftOf,
  goalOf,
  goesLive,
  momentOf,
  phaseOf,
  saudiLocal,
  saudiStamp,
  stampOf,
  wholeIn,
  type Campaign,
  type CampaignDraft,
  type CampaignPhase,
  type QuestDraft,
} from "#src/lib/console-questify.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";

/**
 * What a press on the page of Questify quests is about to do, said before it. The server's own rules (migrations 0066 and
 * 0164): players have the shown quests of a published campaign from its start to its end, nothing that is shown goes back
 * to a draft, and XP is read in the moment it is paid.
 */

/** Where a quest is changed: its campaign, null for one that is always there; and when, which decides who sees it. */
export type Place = Readonly<{ campaign: Campaign | null; now: number }>;

/** Where a quest stands for players: as its campaign does, unless it is a draft or retired itself. */
export const questPhaseOf = (
  { status }: Pick<AdminQuest, "status">,
  { campaign, now }: Place,
): CampaignPhase =>
  status !== "active" ? status : campaign === null ? "running" : phaseOf(campaign, now);

// ---------------------------------------------------------------- a row

/** How many players finished a quest; nothing while the server could not count them, or before anybody could play it. */
export function finishedIn(
  quest: AdminQuest,
  place: Place,
  language: Language,
): string | undefined {
  const played = !["draft", "upcoming"].includes(questPhaseOf(quest, place));
  return played && quest.finished !== undefined
    ? translatorFor(language)("hq.questify.finished", {
        count: formatNumber(quest.finished, language),
      })
    : undefined;
}

// ---------------------------------------------------------------- publishing a campaign

const FORMS: Readonly<Partial<Record<Intl.LDMLPluralRule, MessageKey>>> = {
  one: "hq.questify.goes.one",
  two: "hq.questify.goes.two",
  few: "hq.questify.goes.few",
};

/** "2 quests from 4 Mar 2027 04:00", «مهمتان تبدآن في 4 مارس 2027 04:00»: the noun goes with its number. */
const goesFrom = (count: number, startsAt: string, language: Language): string =>
  translatorFor(language)(
    FORMS[new Intl.PluralRules(language).select(count)] ?? "hq.questify.goes.many",
    {
      count: formatNumber(count, language),
      time: isolate(saudiStamp(startsAt, language)),
    },
  );

/** What publishing a campaign does: the quests players get and from when, and the drafts that stay behind, by name. */
export function publishing(
  { quests, startsAt }: Campaign,
  language: Language,
): Readonly<{ goes: string; held?: string }> {
  const t = translatorFor(language);
  const shown = quests.filter(({ status }) => status === "active").length;
  const held = quests
    .filter(({ status }) => status === "draft")
    .map(({ title }) => isolate(textIn(title, language)));
  return {
    goes: shown === 0 ? t("console.questify.noQuests") : goesFrom(shown, startsAt, language),
    ...(held.length === 0
      ? {}
      : { held: t("hq.questify.held", { names: joinList(held, language) }) }),
  };
}

// ---------------------------------------------------------------- a quest

/** The word on a quest's button: it says when players have the quest already. */
export function questAction(draft: QuestDraft, quest: AdminQuest | null, place: Place): MessageKey {
  if (goesLive(draft, quest, place.campaign)) {
    return "hq.questify.live.go";
  }
  const phase = quest === null ? "draft" : questPhaseOf(quest, place);
  return phase === "running"
    ? "hq.questify.quest.update"
    : phase === "upcoming"
      ? "hq.questify.quest.updateNext"
      : "hq.questify.saveDraft";
}

/** Whom a change of a quest or a campaign reaches, and from when; `starts` is the start of the campaign in Saudi time. */
function reachOf(phase: CampaignPhase, starts: string, language: Language): string {
  const t = translatorFor(language);
  if (phase === "running") {
    return t("hq.questify.reach.now");
  }
  return phase === "upcoming"
    ? t("hq.questify.reach.from", { time: isolate(momentOf(starts, language)) })
    : t("hq.questify.reach.hidden");
}

/** A number as it was and as it will be, each in its words; nothing while no whole number is typed. */
function counted(was: number, typed: string, say: (value: number) => string): readonly Step[] {
  const will = wholeIn(typed);
  return Number.isNaN(will) || will === was ? [] : [{ from: say(was), to: say(will) }];
}

/** What it takes to finish it: as long as nobody can play it, what it counts may change as well as how much. */
function goalSteps(quest: AdminQuest, draft: QuestDraft, language: Language): readonly Step[] {
  const target = wholeIn(draft.target);
  const [from, to] = [goalOf(quest, language), goalOf({ metric: draft.metric, target }, language)];
  return Number.isNaN(target) || from === to ? [] : [{ from, to }];
}

const SHOWN: Readonly<Partial<Record<CampaignPhase, MessageKey>>> = {
  running: "hq.questify.running",
  upcoming: "hq.questify.upcoming",
};

/** A draft that is none any more: players have it, or will at the start, or once its campaign is published. */
function shownSteps(
  quest: AdminQuest,
  draft: QuestDraft,
  phase: CampaignPhase,
  language: Language,
): readonly Step[] {
  const t = translatorFor(language);
  return quest.status === "draft" && draft.status === "active"
    ? [
        {
          from: t("console.questify.questStatus.draft"),
          to: t(SHOWN[phase] ?? "hq.questify.joins"),
        },
      ]
    : [];
}

const says = ({ steps }: Becoming): boolean => steps.length > 0;

/** What saving a quest does. Its XP pays who finishes it from then on; what was paid is not touched. */
export function questBecoming(
  quest: AdminQuest | null,
  draft: QuestDraft,
  place: Place,
  language: Language,
): readonly Becoming[] {
  const t = translatorFor(language);
  const phase = questPhaseOf({ status: draft.status }, place);
  const reach = reachOf(phase, saudiLocal(place.campaign?.startsAt ?? ""), language);
  const title = { ar: draft.titleAr, en: draft.titleEn };
  if (quest === null) {
    return [{ steps: nameSteps(null, title, language), reach }].filter(says);
  }
  const number = (value: number) => formatNumber(value, language);
  const pays = (xp: number) => t("questifyQuests.xp", { xp: number(xp) });
  const paid = phase === "running" ? t("hq.questify.reach.paid") : reach;
  return [
    { steps: shownSteps(quest, draft, phase, language), reach },
    { steps: nameSteps(quest.title, title, language), reach },
    { steps: goalSteps(quest, draft, language), reach },
    {
      what: t("hq.questify.place"),
      steps: counted(quest.position, draft.position, number),
      reach,
    },
    { steps: counted(quest.xp, draft.xp, pays), reach: paid },
  ].filter(says);
}

// ---------------------------------------------------------------- a campaign

/** The word on a campaign's button: it says when players have the campaign already, or will at its start. */
export function campaignAction(campaign: Campaign | null, now: number): MessageKey {
  const phase = campaign === null ? "draft" : phaseOf(campaign, now);
  return phase === "running"
    ? "hq.questify.campaign.update"
    : phase === "upcoming"
      ? "hq.questify.campaign.updateNext"
      : "hq.questify.saveDraft";
}

/** What saving a campaign does: another name, another start or another end, and whom that reaches. */
export function campaignBecoming(
  campaign: Campaign | null,
  draft: CampaignDraft,
  now: number,
  language: Language,
): readonly Becoming[] {
  const t = translatorFor(language);
  const name = { ar: draft.nameAr, en: draft.nameEn };
  if (campaign === null) {
    const reach = t("hq.questify.reach.hidden");
    return [{ steps: nameSteps(null, name, language), reach }].filter(says);
  }
  const was = campaignDraftOf(campaign);
  const reach = reachOf(phaseOf(campaign, now), draft.startsAt || was.startsAt, language);
  const moved = (at: "startsAt" | "endsAt"): readonly Step[] =>
    draft[at] === "" || draft[at] === was[at]
      ? []
      : [{ from: stampOf(was[at], language), to: stampOf(draft[at], language) }];
  return [
    { steps: nameSteps(campaign.name, name, language), reach },
    { what: t("hq.questify.starts"), steps: moved("startsAt"), reach },
    { what: t("hq.questify.ends"), steps: moved("endsAt"), reach },
  ].filter(says);
}
