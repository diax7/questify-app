import {
  formatEventTime,
  isQuestType,
  type Language,
  type MemberMaps,
  type MessageKey,
  type QuestDifficulty,
} from "@questify/shared";
import { IDEA_ART } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import type { LineIcon } from "#src/components/Row.tsx";
import type { TagTone } from "#src/components/Tag.tsx";
import { ribbonLines, withLiveLeft } from "#src/event/first-bonus.ts";
import { countsDown, type LiveState } from "#src/event/polls.ts";
import { isSpent, stateText } from "#src/event/quest-state.ts";
import { scanFallback, type Quest } from "#src/event/quests-api.ts";
import { endText, isPast } from "#src/event/span-until.ts";
import type { Translate } from "#src/i18n/words.ts";
import type { PlatformName } from "#src/platform/capabilities.ts";
import { questAvailability } from "#src/quests/web-availability.ts";
import { times } from "#src/seal/seal-words.ts";

/** What the words of a quest's page are made with. */
export type Speech = Readonly<{
  t: Translate;
  language: Language;
  /** Of the event, for times. */
  timeZone: string;
  /** What `/live` last said of what is left of each first bonus. */
  live: Pick<LiveState, "firstBonus">;
  /** By the server's clock. */
  now: number;
}>;

/** One short fact on the line under a quest's name. */
export type Chip = Readonly<{
  key: string;
  label: string;
  tone: TagTone;
  art?: ArtName;
  icon?: LineIcon;
}>;

const LEVELS: Readonly<Record<QuestDifficulty, MessageKey>> = {
  easy: "games.level.easy",
  medium: "games.level.medium",
  hard: "games.level.hard",
};

/** That it is done; before that, and of a game nobody won, how hard its organizer says it is. */
function standing(quest: Quest, { t }: Speech): Chip | null {
  const { state, difficulty } = quest;
  if (state === "done" && !isSpent(quest))
    return { key: "standing", label: t("questsTab.done"), tone: "good", art: IDEA_ART.done };
  return difficulty === null
    ? null
    : { key: "standing", label: t(LEVELS[difficulty]), tone: "calm" };
}

/** The bonus for being among the first: what is left of it, or that this player has it. */
function firstBonus(quest: Quest, { t, language, live }: Speech): Chip | null {
  const bonus = withLiveLeft(quest.firstBonus, quest.id, live.firstBonus);
  if (bonus === null || (quest.state === "done" && bonus.mine === null)) return null;
  const { title, detail } = ribbonLines(bonus, t, language);
  const tone = bonus.mine !== null ? "good" : bonus.left === 0 ? "calm" : "hot";
  return { key: "first", label: `${title}: ${detail}`, tone, icon: "ribbon-outline" };
}

/** When a quest ends: a flash quest has an end of its own. */
const endOf = ({ flash, closesAt }: Quest): string | null => flash?.closesAt ?? closesAt;

/**
 * "×2" beside what a quest pays, with its own end only where that comes first: a quest that closes earlier has said so.
 * It is over for an answer in review, whose value has it in it or not (`waitingPoints`).
 */
export function boostOf(quest: Quest, { t, language, now }: Speech): string | null {
  const { boost: running, state, points, waiting } = quest;
  if (running === null || state === "done" || waiting > 0 || points <= 0) return null;
  // The list can be older than the end of what it says is running.
  if (isPast(running.endsAt, now)) return null;
  const twice = times(running.multiplier, language);
  const end = endOf(quest);
  if (end !== null && Date.parse(end) <= Date.parse(running.endsAt)) return twice;
  return `${twice} · ${endText(running.endsAt, { t, language, now })}`;
}

/**
 * How long it can still be played, which is nothing to somebody whose answer is with the team. A live poll counts its last
 * ten minutes itself, where its options are.
 */
function closing(quest: Quest, { t, language, now }: Speech): Chip | null {
  const { flash, livePoll, state, waiting } = quest;
  const end = endOf(quest);
  if (state !== "open" || waiting > 0 || end === null) return null;
  if (livePoll && countsDown((Date.parse(end) - now) / 1000)) return null;
  return {
    key: "closing",
    label: endText(end, { t, language, now }),
    tone: flash === null ? "calm" : "hot",
    art: IDEA_ART.time,
  };
}

/** How often it has been done of the times it counts; a meeting says that itself. */
function repeats({ type, state, repeatCap: cap, done }: Quest, { t }: Speech): Chip | null {
  if (cap <= 1 || type === "meet" || state === "done") return null;
  return {
    key: "repeats",
    label: t("questsTab.repeat", { done, cap }),
    tone: "calm",
    icon: "repeat-outline",
  };
}

/** The facts under what a quest pays, the most important one first. */
export const chipsOf = (quest: Quest, speech: Speech): readonly Chip[] =>
  [standing, closing, firstBonus, repeats]
    .map((chip) => chip(quest, speech))
    .filter((chip) => chip !== null);

/** Why a quest cannot be played now, with a picture of the reason. */
export type Reason = Readonly<{ art: ArtName; text: string }>;

/** A kind of quest this version of the app does not know can still be scanned while its printed code works (F-282). */
const outdated = (quest: Quest, { t }: Speech): Reason | null =>
  scanFallback(quest) ? null : { art: IDEA_ART.device, text: t("questsTab.unknown") };

function opening({ opensAt }: Quest, { t, language, timeZone }: Speech): Reason {
  const text =
    opensAt === null
      ? t("questsTab.notOpen.notStarted")
      : t("quests.opens", { time: formatEventTime(new Date(opensAt), timeZone, language) });
  return { art: IDEA_ART.time, text };
}

/** On the web a quest that only a tag can finish needs the phone app (T-803). */
function missing(quest: Quest, { t }: Speech, platform: PlatformName): Reason | null {
  const available = questAvailability(platform, quest);
  return available.kind === "needs_app" ? { art: IDEA_ART.device, text: t(available.text) } : null;
}

const SHUT_ART: Readonly<Record<string, ArtName>> = {
  locked: IDEA_ART.locked,
  closed: IDEA_ART.shut,
};

/** The reason a quest cannot be played now, or null for one that can, or that is done. */
export function whyNot(quest: Quest, speech: Speech, platform: PlatformName): Reason | null {
  if (quest.state === "done") return null;
  if (!isQuestType(quest.type)) return outdated(quest, speech);
  if (quest.state === "not_yet") return opening(quest, speech);
  if (quest.state === "open") return missing(quest, speech, platform);
  const text = stateText(quest, speech.t, speech.language, speech.timeZone);
  return text === null ? null : { art: SHUT_ART[quest.state] ?? IDEA_ART.time, text };
}

/** A way to finish a quest that is proven at a place or by a person. */
export type Proof = Readonly<{
  /** Hold the phone to a tag, scan a code, show the own code to staff, or show it to a kiosk. */
  way: "tap" | "scan" | "show" | "kiosk";
  label: MessageKey;
}>;

/** Every way a quest can be proven, the quickest first, by the method the event chose for it. */
const PROOFS: readonly (Proof & Readonly<{ method: string }>)[] = [
  { method: "nfc", way: "tap", label: "quests.action.tapNfc" },
  { method: "quest_qr", way: "scan", label: "questsTab.scan" },
  { method: "screen_qr", way: "scan", label: "quests.action.scanScreen" },
  { method: "my_qr", way: "show", label: "quests.showMyQr" },
  { method: "kiosk", way: "kiosk", label: "quests.action.kiosk" },
];

/**
 * The ways an open quest can be finished here, the quickest first. A code that is only ever on a station's screen says
 * so; of a kind this version does not know only the printed code is left (F-282).
 */
export function proofsOf(quest: Quest, nfc: boolean): readonly Proof[] {
  if (quest.state !== "open") return [];
  const by = (method: string) => quest.verification.includes(method);
  const known = isQuestType(quest.type);
  const usable = (method: string) =>
    method === "nfc" ? known && nfc : method === "quest_qr" || known;
  const twice = (method: string) => method === "screen_qr" && by("quest_qr");
  return PROOFS.filter(({ method }) => by(method) && usable(method) && !twice(method)).map(
    ({ way, label }) => ({ way, label }),
  );
}

/** Where the map shows this quest, or null while no map does. */
export function pinOf(
  data: MemberMaps | undefined,
  questId: string,
): Readonly<{ map: string; pin: string }> | null {
  for (const map of data?.maps ?? []) {
    const pin = map.pins.find(({ quest }) => quest?.id === questId);
    if (pin !== undefined) return { map: map.id, pin: pin.id };
  }
  return null;
}
