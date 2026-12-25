import { QUEST_TYPE_NAMES, type MessageKey, type QuestType } from "@questify/shared";

/** What a player does, in one word: the four groups the kinds of quests stand in when somebody chooses one. */
export const FAMILIES = ["find", "answer", "make", "meet"] as const;
export type Family = (typeof FAMILIES)[number];

const KINDS: Readonly<Record<Family, readonly QuestType[]>> = {
  find: ["scan_qr", "enter_code", "passport", "location"],
  answer: ["quiz", "vote", "survey"],
  make: ["submission", "challenge", "game"],
  meet: ["meet", "share"],
};

/** Each kind's short name. */
export const KIND_NAMES: Readonly<Record<QuestType, MessageKey>> = {
  scan_qr: "editors.kind.scanQr",
  enter_code: "editors.kind.enterCode",
  passport: "editors.kind.passport",
  location: "editors.kind.location",
  quiz: "editors.kind.quiz",
  vote: "editors.kind.vote",
  survey: "editors.kind.survey",
  submission: "editors.kind.submission",
  challenge: "editors.kind.challenge",
  game: "editors.kind.game",
  meet: "editors.kind.meet",
  share: "editors.kind.share",
};

/** What a team has to know about a kind, behind the info button; a kind that explains itself has none. */
export const KIND_NOTES: Readonly<Partial<Record<QuestType, MessageKey>>> = {
  challenge: "quests.challenge.note",
  survey: "quests.survey.note",
  share: "quests.share.note",
  vote: "quests.vote.note",
  quiz: "quests.quiz.note",
  game: "quests.game.note",
  meet: "quests.meet.note",
  passport: "quests.passport.note",
  location: "quests.location.note",
};

/** The kinds somebody can choose from, by family: a check-in at a spot only where the platform allows it (ruling R16). */
export const kindsByFamily = (
  locationOn: boolean,
): readonly Readonly<{ family: Family; kinds: readonly QuestType[] }>[] =>
  FAMILIES.map((family) => ({
    family,
    kinds: KINDS[family].filter((kind) => locationOn || kind !== "location"),
  }));

/** The kind an address names; undefined for anything else. */
export const kindNamed = (text: string | null): QuestType | undefined =>
  QUEST_TYPE_NAMES.find((kind) => kind === text);
