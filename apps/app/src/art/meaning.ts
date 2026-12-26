import {
  coverArt,
  EVENT_COVERS,
  isQuestType,
  type AchievementTier,
  type Avatar,
  type CurrencyIcon,
  type EventCover,
  type MapAmenity,
  type QuestType,
  type SessionKind,
  type TicketKind,
} from "@questify/shared";
import type { ArtName } from "#src/art/registry.ts";

/**
 * What each picture stands for. One idea has one picture and one picture has one idea (`docs/design/LANTERN_TRAIL.md`),
 * so a person learns a picture once: `meaning.test.ts` fails when two ideas share one.
 */

/** Ideas that are the same wherever they appear: on a card, in a notice, on a page with nothing on it. */
export const IDEA_ART = {
  agenda: "calendar",
  announcement: "horn",
  dailyChallenge: "daily-challenge",
  dailyWord: "daily-word",
  device: "phone",
  done: "check",
  doublePoints: "bolt",
  help: "service-bell",
  hidden: "search",
  idea: "idea",
  invitation: "invitation",
  light: "lantern-lit",
  locked: "padlock",
  notice: "bell",
  open: "gate-open",
  photo: "photo",
  prizeDesk: "place-prizes",
  questify: "mark",
  ranking: "podium",
  rankPrize: "trophy",
  season: "season",
  shut: "gate-closed",
  staff: "op-tools",
  streak: "flame",
  streakShield: "streak-shield",
  time: "hourglass",
  xp: "xp",
} as const satisfies Record<string, ArtName>;

/** The places in the two bars at the bottom. Profile has none: it shows the player's own character. */
export const TAB_ART = {
  camp: "tab-camp",
  explore: "tab-explore",
  journey: "tab-journey",
  event: "tab-home",
  quests: "tab-quests",
  map: "tab-map",
  rewards: "tab-rewards",
} as const satisfies Record<string, ArtName>;

type QuestPictures = Readonly<{
  /** The object on a row, a pin or a button. */
  icon: ArtName;
  /** The place on the quest's own page. */
  scene: ArtName;
  /** The enamel seal a person keeps after finishing it. */
  seal: ArtName;
}>;

export const QUEST_ART: Readonly<Record<QuestType, QuestPictures>> = {
  enter_code: { icon: "quest-code", scene: "scene-gate", seal: "seal-lantern" },
  quiz: { icon: "quest-quiz", scene: "scene-lookout", seal: "seal-telescope" },
  game: { icon: "quest-game", scene: "scene-souk", seal: "seal-chest" },
  vote: { icon: "quest-vote", scene: "scene-skylanterns", seal: "seal-moon" },
  location: { icon: "quest-location", scene: "scene-signpost", seal: "seal-palm" },
  share: { icon: "quest-share", scene: "scene-courier", seal: "seal-falcon" },
  submission: { icon: "quest-submission", scene: "scene-writing", seal: "seal-quill" },
  survey: { icon: "quest-survey", scene: "scene-majlis", seal: "seal-tablet" },
  scan_qr: { icon: "quest-scan", scene: "scene-mosaic", seal: "seal-mosaic" },
  challenge: { icon: "quest-challenge", scene: "scene-summit", seal: "seal-peak" },
  passport: { icon: "quest-passport", scene: "scene-caravan", seal: "seal-camel" },
  meet: { icon: "quest-meet", scene: "scene-hearth", seal: "seal-cups" },
};

/** A quest type a newer server sends and this app does not know yet. Its seal only says that it is done. */
const UNKNOWN_QUEST: QuestPictures = {
  icon: "backpack",
  scene: "scene-oasis",
  seal: IDEA_ART.done,
};

/** A quest that asks for a photo and nothing else: the letter with the feather is an answer in words. */
const PHOTO_QUEST: QuestPictures = {
  icon: IDEA_ART.photo,
  scene: "scene-photo",
  seal: "seal-photo",
};

/** What a quest's pictures go by: its type, or `photo` for an answer that can only be a photo. */
export function pictureKind({
  type,
  submission,
}: Readonly<{
  type: string;
  submission?: Readonly<{ accepts: readonly string[] }> | null | undefined;
}>): string {
  const only = type === "submission" && submission?.accepts.join() === "photo";
  return only ? "photo" : type;
}

export const questArt = (kind: string): QuestPictures => {
  if (kind === "photo") return PHOTO_QUEST;
  return isQuestType(kind) ? QUEST_ART[kind] : UNKNOWN_QUEST;
};

export const SESSION_ART: Readonly<Record<SessionKind, ArtName>> = {
  talk: "session-talk",
  workshop: "session-workshop",
  activity: "session-activity",
};

export const AMENITY_ART: Readonly<Record<MapAmenity, ArtName>> = {
  prayer: "amenity-prayer",
  toilets: "amenity-toilets",
  food: "amenity-food",
  info: "amenity-info",
  first_aid: "amenity-first-aid",
};

export const MEDAL_ART: Readonly<Record<AchievementTier, ArtName>> = {
  gold: "medal-gold",
  silver: "medal-silver",
  bronze: "medal-bronze",
};

/** The three pictures a rank has; every other place shows its number. */
export function rankArt(place: number): ArtName | null {
  if (place === 1) return "medal-gold";
  if (place === 2) return "medal-silver";
  return place === 3 ? "medal-bronze" : null;
}

const REWARD_ART: Readonly<Record<string, ArtName>> = {
  food: "reward-food",
  merch: "reward-merch",
  digital: "reward-digital",
  experience: "reward-ticket",
  gift: "reward-gift",
};

/** Rewards whose own name says what they are get that very thing. The picture never stands in for the name. */
const NAMED_REWARDS: readonly (readonly [RegExp, ArtName])[] = [
  [/\b(?:pins?|brooch)\b|دبوس|بروش/i, "reward-pin"],
  [/\bcoffee\b|قهوة/i, "reward-coffee"],
  [/stargaz|telescope|observatory|رصد النجوم|تلسكوب|مرصد/i, "reward-tour"],
];

/** The picture under a name the server sends; null for one this build does not know. */
const picked = (pictures: Readonly<Record<string, ArtName>>, key: string | null | undefined) =>
  typeof key === "string" && Object.hasOwn(pictures, key) ? (pictures[key] ?? null) : null;

export function rewardArt(
  reward: Readonly<{ name: { ar: string; en: string }; kind: string; section?: string | null }>,
): ArtName {
  const name = `${reward.name.en} ${reward.name.ar}`;
  const named = NAMED_REWARDS.find(([pattern]) => pattern.test(name));
  if (named !== undefined) return named[1];
  return picked(REWARD_ART, reward.kind === "item" ? reward.section : reward.kind) ?? "reward-gift";
}

export const CURRENCY_ART: Readonly<Record<CurrencyIcon, ArtName>> = {
  coin: "coin-classic",
  crownCoin: "coin-crown",
  gem: "coin-gem",
  leaf: "coin-leaf",
  star: "coin-star",
};

export const AVATAR_ART: Readonly<Record<Avatar, ArtName>> = {
  falcon: "avatar-falcon",
  fox: "avatar-fox",
  camel: "avatar-camel",
  owl: "avatar-owl",
  lantern: "avatar-lantern",
  "explorer-hat": "avatar-hat",
};

/** Characters a player earns and wears; the catalogue names each by key (`item.visual_key`). */
const EARNED_CHARACTERS: Readonly<Record<string, ArtName>> = {
  chest: "treasure-closed",
  "sand-cat": "avatar-cat",
  oryx: "avatar-oryx",
  horse: "avatar-horse",
};

/** The picture of an avatar or of a character that is worn; null for one a newer server adds. */
export const characterArt = (key: string | null | undefined): ArtName | null =>
  picked(AVATAR_ART, key) ?? picked(EARNED_CHARACTERS, key);

/** The same characters drawn large, for the stage on a player's own page (`src/screens/CharacterStage.tsx`). */
const FIGURES: Partial<Record<ArtName, ArtName>> = {
  "avatar-falcon": "figure-falcon",
  "avatar-fox": "figure-fox",
  "avatar-camel": "figure-camel",
  "avatar-owl": "figure-owl",
  "avatar-lantern": "figure-lantern",
  "avatar-hat": "figure-hat",
  "avatar-cat": "figure-cat",
  "avatar-oryx": "figure-oryx",
  "avatar-horse": "figure-horse",
  "treasure-closed": "figure-chest",
};

export const figureArt = (character: ArtName): ArtName => FIGURES[character] ?? character;

/** The frames around a character: `frame-01` to `frame-14` come with levels, the others with achievements. */
const FRAMES = [
  "frame-01",
  "frame-02",
  "frame-03",
  "frame-04",
  "frame-05",
  "frame-06",
  "frame-07",
  "frame-08",
  "frame-09",
  "frame-10",
  "frame-11",
  "frame-12",
  "frame-13",
  "frame-14",
  "frame-15",
  "frame-16",
  "frame-17",
  "frame-18",
  "frame-19",
  "frame-20",
] as const satisfies readonly ArtName[];

/** The picture of a frame that is worn; null for none and for one a newer server adds. */
export const frameArt = (key: string | null | undefined): ArtName | null =>
  FRAMES.find((frame) => frame === key) ?? null;

/** Five crests for thirty levels, so a person sees from afar how far somebody has come. The first level of each. */
const CRESTS = [
  [25, "crest-emerald"],
  [18, "crest-gold"],
  [12, "crest-silver"],
  [6, "crest-copper"],
  [1, "crest-wood"],
] as const satisfies readonly (readonly [number, ArtName])[];

export const crestArt = (level: number): ArtName =>
  CRESTS.find(([from]) => level >= from)?.[1] ?? "crest-wood";

/** The picture of an event that has none of its own: the place its name speaks of, the same one its team sees on the web. */
export { coverArt };

/** Each of those pictures as a print in one ink. They hold no colour: whoever draws one gives it its ink (`tintColor`). */
const PRINTS = {
  "cover-campus": "ink-campus",
  "cover-expo": "ink-expo",
  "cover-festival": "ink-festival",
  "cover-garden": "ink-garden",
  "cover-mountain": "ink-mountain",
  "cover-seaside": "ink-seaside",
} as const satisfies Readonly<Record<EventCover, ArtName>>;

/** What stands in the passport stamp of an event without a logo (FR-709). */
export const printArt = (event: Parameters<typeof coverArt>[0]): ArtName => PRINTS[coverArt(event)];

/** What a request for help is about. */
export const HELP_ART: Readonly<Record<TicketKind, ArtName>> = {
  question: "help-question",
  problem: "help-problem",
  prize: "help-prize",
  report_player: "help-report",
  app_problem: "help-app",
  suggestion: IDEA_ART.idea,
};

/** What a notice is about, by its kind (`NOTIFICATION_TARGETS`): the picture that idea has everywhere else. */
const NOTICE_ART: Readonly<Record<string, ArtName>> = {
  join_accepted: IDEA_ART.open,
  join_declined: IDEA_ART.shut,
  invitation: IDEA_ART.invitation,
  event_soon: IDEA_ART.time,
  announcement: IDEA_ART.announcement,
  group_push_event: IDEA_ART.announcement,
  poll_sent: QUEST_ART.vote.icon,
  flash_quest: TAB_ART.quests,
  category_open: TAB_ART.quests,
  category_hint: IDEA_ART.hidden,
  boost_start: IDEA_ART.doublePoints,
  community_step: IDEA_ART.light,
  submission_approved: IDEA_ART.done,
  submission_rejected: QUEST_ART.submission.icon,
  rank_top_ten: IDEA_ART.ranking,
  rank_top_ten_exit: IDEA_ART.ranking,
  rank_prize: IDEA_ART.rankPrize,
  reward_ready: "reward-gift",
  reward_ending: IDEA_ART.time,
  shop_closing: TAB_ART.rewards,
  session_reminder: IDEA_ART.agenda,
  session_message: IDEA_ART.agenda,
  streak_reminder: IDEA_ART.streak,
  help_answered: IDEA_ART.help,
  help_answered_questify: IDEA_ART.help,
  help_solved: IDEA_ART.help,
  staff_briefing: IDEA_ART.staff,
  username_changed: IDEA_ART.questify,
  data_exported: IDEA_ART.questify,
  group_push_promo: IDEA_ART.questify,
};

/** The picture beside a notice; a bell for a kind a newer server adds. */
export const noticeArt = (kind: string): ArtName => picked(NOTICE_ART, kind) ?? IDEA_ART.notice;

/** The catalogue names an achievement's badge by key (`achievement.visual_key`). */
const BADGE_ART: Readonly<Record<string, ArtName>> = {
  "ach-first-steps": "badge-steps",
  "ach-collector": "badge-collector",
  "ach-swift": "badge-roamer",
  "ach-summit": "badge-summit",
  "ach-social": "badge-together",
  "ach-power-up": "badge-power",
};

export const badgeArt = (visualKey: string): ArtName | null => picked(BADGE_ART, visualKey);

/**
 * Every family whose pictures must differ from one another and from the other families. Notices are none: each borrows
 * the picture of what it is about.
 */
export const FAMILIES: Readonly<Record<string, readonly ArtName[]>> = {
  ideas: Object.values(IDEA_ART),
  tabs: Object.values(TAB_ART),
  unknownQuest: [UNKNOWN_QUEST.icon, UNKNOWN_QUEST.scene],
  questIcons: Object.values(QUEST_ART).map((quest) => quest.icon),
  questScenes: Object.values(QUEST_ART).map((quest) => quest.scene),
  questSeals: Object.values(QUEST_ART).map((quest) => quest.seal),
  sessions: Object.values(SESSION_ART),
  amenities: Object.values(AMENITY_ART),
  medals: Object.values(MEDAL_ART),
  rewards: [...Object.values(REWARD_ART), ...NAMED_REWARDS.map(([, art]) => art)],
  currencies: Object.values(CURRENCY_ART),
  avatars: Object.values(AVATAR_ART),
  characters: Object.values(EARNED_CHARACTERS),
  figures: Object.values(FIGURES),
  frames: FRAMES,
  crests: CRESTS.map(([, crest]) => crest),
  covers: EVENT_COVERS,
  prints: Object.values(PRINTS),
  // A suggestion is an idea, so it borrows that one's picture.
  help: Object.values(HELP_ART).filter((art) => art !== IDEA_ART.idea),
  badges: Object.values(BADGE_ART),
};
