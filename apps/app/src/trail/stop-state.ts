import {
  formatNumber,
  isQuestType,
  joinList,
  type EventTerms,
  type Language,
  type MemberSponsor,
} from "@questify/shared";
import { IDEA_ART } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import type { LineIcon } from "#src/components/Row.tsx";
import type { TagTone } from "#src/components/Tag.tsx";
import { amountLabel } from "#src/event/amount.ts";
import { spanText } from "#src/event/countdown.ts";
import { withLiveLeft, type LiveFirstBonus } from "#src/event/first-bonus.ts";
import { isLit } from "#src/event/lantern.ts";
import { stateText } from "#src/event/quest-state.ts";
import { scanFallback, type Quest } from "#src/event/quests-api.ts";
import { whenText } from "#src/event/when.ts";
import { textIn } from "#src/i18n/text.ts";
import type { Translate } from "#src/i18n/words.ts";

/**
 * How a stop stands on the trail: nothing is left to do once it is `done`, `open` can be played now, `waiting` has been
 * answered and is with the event's team, `soon` opens by itself, `shut` cannot be played.
 */
export type Look = "done" | "open" | "waiting" | "soon" | "shut";

/** The one short fact of a stop, beside its points when it has any. */
export type Mark = Readonly<{
  label: string;
  tone: TagTone;
  art?: ArtName;
  icon?: LineIcon;
  /** It ends then: Home's own tag shows it, so both always say the same. */
  ends?: Readonly<{ endsAt: string; zone: string }>;
}>;

export type StopView = Readonly<{
  look: Look;
  /** Its lantern burns, also while it can be done again. */
  lit: boolean;
  title: string;
  /** What it gives, or gave, as it is written beside the coin; null when that is nothing. */
  points: string | null;
  mark: Mark | null;
  /** All of it in words, for a screen reader. */
  said: string;
}>;

/** What the words are made with. */
export type Speech = Readonly<{
  t: Translate;
  language: Language;
  timeZone: string;
  terms: EventTerms;
  /** What `/live` last said is left of each first bonus. */
  live: readonly LiveFirstBonus[];
  now: number;
}>;

/**
 * How a quest stands on the trail. An answer that was sent in time is still with the event's team once the quest, or the
 * event, is over. A quest of a type this build does not know is open only while its printed code still works (F-282).
 */
export function lookOf(quest: Quest): Look {
  if (quest.state === "done") return "done";
  if (quest.waiting > 0) return "waiting";
  if (quest.state === "not_yet") return "soon";
  if (quest.state !== "open") return "shut";
  return isQuestType(quest.type) || scanFallback(quest) ? "open" : "shut";
}

const MINUTE = 60_000;

/** The time until `iso`. What ends or opens within the minute still says one. */
const timeTo = (iso: string, now: number): number => Math.max(MINUTE, Date.parse(iso) - now);

/** What makes a quest worth more, or worth doing first. The most urgent one speaks: it ends, it runs out, it is doubled. */
function hotMark(quest: Quest, speech: Speech): Mark | null {
  const { t, language, timeZone: zone, live, now } = speech;
  if (quest.flash !== null) {
    const endsAt = quest.flash.closesAt;
    const label = t("town.until", { time: whenText(endsAt, now, zone, language) });
    return { label, tone: "hot", ends: { endsAt, zone } };
  }
  const bonus = withLiveLeft(quest.firstBonus, quest.id, live);
  if (bonus !== null && bonus.mine === null && bonus.left > 0) {
    const values = {
      points: formatNumber(bonus.points, language),
      left: formatNumber(bonus.left, language),
    };
    return { label: t("quest.firstBonus.left", values), tone: "hot" };
  }
  return quest.boost === null
    ? null
    : { label: t("quests.boost.badge"), tone: "hot", art: IDEA_ART.doublePoints };
}

/** How far a player is with a quest that takes several goes. */
function begunMark(quest: Quest, { t, language }: Speech): Mark | null {
  if (quest.steps !== null && quest.steps.done > 0) {
    const values = {
      done: formatNumber(quest.steps.done, language),
      needed: formatNumber(quest.steps.needed, language),
    };
    return { label: t("questsTab.passport", values), tone: "calm" };
  }
  if (quest.repeatCap <= 1 || quest.done === 0) return null;
  return { label: t("questsTab.repeat", { done: quest.done, cap: quest.repeatCap }), tone: "calm" };
}

const calm = (label: string): Mark => ({ label, tone: "calm" });

/** Why a quest that is not open is not, in a word: its own page, its stage and the event say the rest. */
function shutMark({ state }: Quest, { t }: Speech): Mark | null {
  if (state === "locked") return { ...calm(t("town.locked")), icon: "lock-closed" };
  if (state === "closed") return calm(t("town.ended"));
  return state === "paused" ? calm(t("town.paused")) : null;
}

function markOf(quest: Quest, look: Look, speech: Speech): Mark | null {
  const { t, language, now } = speech;
  if (look === "open") return hotMark(quest, speech) ?? begunMark(quest, speech);
  if (look === "waiting") return { label: t("town.inReview"), tone: "hot" };
  if (look === "soon" && quest.opensAt !== null) {
    const span = spanText(timeTo(quest.opensAt, now), language) ?? "";
    return calm(t("eventHome.startsIn", { span }));
  }
  return look === "shut" ? shutMark(quest, speech) : null;
}

/**
 * What it gave once it is done, and what it gives while it can be played; a quiz says the most it can give. What an answer in
 * review will pay is settled, whatever has begun or ended since it was sent.
 */
function worthOf(quest: Quest, look: Look): number {
  if (look === "done") return quest.earned;
  if (look === "waiting") return quest.waitingPoints ?? quest.points;
  return look === "open" ? quest.points : 0;
}

/** Who presents a quest or a stage. */
export type Presenter = Pick<MemberSponsor, "name"> | undefined;

/** The words beside a sponsor's mark. */
export const presentedBy = (sponsor: Presenter, { t, language }: Speech): string | null =>
  sponsor === undefined
    ? null
    : t("sponsors.presentedBy", { name: textIn(sponsor.name, language) });

/** Where it is and how long it takes (R29). */
function factsOf({ placeName, minutes }: Quest, { t, language }: Speech): readonly string[] {
  const place = placeName === null ? "" : textIn(placeName, language);
  const takes =
    minutes === null ? "" : t("town.minutesSaid", { minutes: formatNumber(minutes, language) });
  return [place, takes].filter((part) => part !== "");
}

/** A quest as its stop on the trail shows it. */
export function stopOf(quest: Quest, speech: Speech, sponsor?: Presenter): StopView {
  const { t, language, terms, timeZone } = speech;
  const look = lookOf(quest);
  const title = textIn(quest.title, language);
  const worth = worthOf(quest, look);
  const points = worth === 0 ? null : `\u2066+${formatNumber(worth, language)}\u2069`;
  const mark = markOf(quest, look, speech);
  // One of a newer type that is open by its printed code would be told as not available here, and an answer in review as over.
  const live = look === "open" || look === "waiting";
  const state = live ? null : stateText(quest, t, language, timeZone);
  const said = [
    title,
    state,
    points === null ? null : amountLabel(t, terms, language, points),
    // `state` has just said in full why it is shut.
    mark === null || look === "shut" ? null : mark.label,
    ...factsOf(quest, speech),
    presentedBy(sponsor, speech),
  ];
  const spoken = joinList(
    said.filter((part) => part !== null),
    language,
  );
  return { look, lit: isLit(quest), title, points, mark, said: spoken };
}
