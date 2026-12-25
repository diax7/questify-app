import {
  isQuestType,
  type AchievementTier,
  type Avatar,
  type CurrencyIcon,
  type QuestType,
} from "@questify/shared";
import { WEB_ART, type WebArtName } from "#src/lib/art-names.ts";

/**
 * What each picture stands for on the web, the same as in the app (`apps/app/src/art/meaning.ts`): one idea has one
 * picture and one picture has one idea, so an organizer sees the picture a player sees. `art-meaning.test.ts` compares
 * the two.
 */
export const IDEA_ART = {
  dailyChallenge: "daily-challenge",
  dailyWord: "daily-word",
  locked: "padlock",
  xp: "xp",
} as const satisfies Record<string, WebArtName>;

export const QUEST_ART: Readonly<Record<QuestType, WebArtName>> = {
  enter_code: "quest-code",
  quiz: "quest-quiz",
  game: "quest-game",
  vote: "quest-vote",
  location: "quest-location",
  share: "quest-share",
  submission: "quest-submission",
  survey: "quest-survey",
  scan_qr: "quest-scan",
  challenge: "quest-challenge",
  passport: "quest-passport",
  meet: "quest-meet",
};

/** A quest's picture; a type this version does not know yet gets the backpack. */
export const questArt = (type: string): WebArtName =>
  isQuestType(type) ? QUEST_ART[type] : "backpack";

export const CURRENCY_ART: Readonly<Record<CurrencyIcon, WebArtName>> = {
  coin: "coin-classic",
  crownCoin: "coin-crown",
  gem: "coin-gem",
  leaf: "coin-leaf",
  star: "coin-star",
};

export const AVATAR_ART: Readonly<Record<Avatar, WebArtName>> = {
  falcon: "avatar-falcon",
  fox: "avatar-fox",
  camel: "avatar-camel",
  owl: "avatar-owl",
  lantern: "avatar-lantern",
  "explorer-hat": "avatar-hat",
};

/** Characters a player earns and wears; the catalogue names each by key. */
export const EARNED_CHARACTERS: Readonly<Record<string, WebArtName>> = {
  chest: "treasure-closed",
  "sand-cat": "avatar-cat",
  oryx: "avatar-oryx",
  horse: "avatar-horse",
};

export const MEDAL_ART: Readonly<Record<AchievementTier, WebArtName>> = {
  gold: "medal-gold",
  silver: "medal-silver",
  bronze: "medal-bronze",
};

/** The catalogue names an achievement's badge by key. */
export const BADGE_ART: Readonly<Record<string, WebArtName>> = {
  "ach-first-steps": "badge-steps",
  "ach-collector": "badge-collector",
  "ach-swift": "badge-roamer",
  "ach-summit": "badge-summit",
  "ach-social": "badge-together",
  "ach-power-up": "badge-power",
};

const picked = (pictures: Readonly<Record<string, WebArtName>>, key: string): WebArtName | null =>
  Object.hasOwn(pictures, key) ? (pictures[key] ?? null) : null;

/** The picture of an avatar or of a character that is earned; null for one this version does not know. */
export const characterArt = (key: string): WebArtName | null =>
  picked(AVATAR_ART, key) ?? picked(EARNED_CHARACTERS, key);

export const badgeArt = (visualKey: string): WebArtName | null => picked(BADGE_ART, visualKey);

const isFrame = (key: string): key is WebArtName => /^frame-\d\d$/.test(key);

/** The picture of a frame around a character; null for one this version does not know. */
export const frameArt = (key: string): WebArtName | null =>
  isFrame(key) && Object.hasOwn(WEB_ART, key) ? key : null;

/** Five crests for thirty levels, so a person sees from afar how far somebody has come. The first level of each. */
export const CRESTS = [
  [25, "crest-emerald"],
  [18, "crest-gold"],
  [12, "crest-silver"],
  [6, "crest-copper"],
  [1, "crest-wood"],
] as const satisfies readonly (readonly [number, WebArtName])[];

export const crestArt = (level: number): WebArtName =>
  CRESTS.find(([from]) => level >= from)?.[1] ?? "crest-wood";

/** What a reward looks like while its organizer gave it no picture of its own. */
export const REWARD_ART: Readonly<Record<string, WebArtName>> = {
  food: "reward-food",
  merch: "reward-merch",
  digital: "reward-digital",
  experience: "reward-ticket",
  gift: "reward-gift",
};

/** Rewards whose own name says what they are get that very thing. */
export const NAMED_REWARDS: readonly (readonly [RegExp, WebArtName])[] = [
  [/\b(?:pins?|brooch)\b|دبوس|بروش/i, "reward-pin"],
  [/\bcoffee\b|قهوة/i, "reward-coffee"],
  [/stargaz|telescope|observatory|رصد النجوم|تلسكوب|مرصد/i, "reward-tour"],
];

export function rewardArt({
  name,
  kind,
  section,
}: Readonly<{
  name: Readonly<{ ar: string | null; en: string | null }>;
  kind: string;
  section: string | null;
}>): WebArtName {
  const words = `${name.en ?? ""} ${name.ar ?? ""}`;
  const named = NAMED_REWARDS.find(([pattern]) => pattern.test(words));
  if (named !== undefined) return named[1];
  return picked(REWARD_ART, kind === "item" ? (section ?? "gift") : kind) ?? "reward-gift";
}

/** The places in the bar at the bottom of the app and of an event. Profile has none: it shows the player's own character. */
export const TAB_ART = {
  event: "tab-home",
  quests: "tab-quests",
  map: "tab-map",
  rewards: "tab-rewards",
  explore: "tab-explore",
} as const satisfies Record<string, WebArtName>;
