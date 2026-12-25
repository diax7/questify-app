import { z } from "zod";
import { GAME_LEVELS, GAME_NAMES } from "#src/games/levels";
import { imageIdSchema } from "#src/images/images";
import { toWesternDigits } from "#src/i18n/digits";

/** An entry code: ASCII letters and digits only, so an Arabic or an English keyboard types the same thing. */
const ENTRY_CODE = /^[A-Za-z0-9]{4,32}$/;

const hintText = z.string().trim().min(1).max(200).optional();
/** An id the dashboard makes for an option, a question or a choice; stable once players answered (ADR-194). */
const itemId = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/);

/** Most organizer pictures per game (migration 0194's `quest_images_ok`). */
export const GAME_IMAGE_LIMITS = { faces: 10, items: 5 } as const;

/** A game's organizer art (T-305b): one field by game; tap rush takes none. */
const gameImages = z.strictObject({
  faces: z.array(imageIdSchema).min(1).max(GAME_IMAGE_LIMITS.faces).optional(),
  picture: imageIdSchema.optional(),
  items: z.array(imageIdSchema).min(1).max(GAME_IMAGE_LIMITS.items).optional(),
});
export type GameImages = z.infer<typeof gameImages>;

/** The one field each game takes: memory match faces, the slide puzzle's picture, catch's items. */
const GAME_IMAGE_FIELD: Readonly<Record<string, keyof GameImages | undefined>> = {
  memory_match: "faces",
  slide_puzzle: "picture",
  catch: "items",
};

function gameImagesFit(game: string, images: GameImages | undefined): boolean {
  if (images === undefined) return true;
  const keys = Object.keys(images).filter((key) => images[key as keyof GameImages] !== undefined);
  const field = GAME_IMAGE_FIELD[game];
  return field !== undefined && keys.length === 1 && keys[0] === field;
}
/** Organizer text of at most `max` characters, in at least one language (FR-1008). */
const organizerText = (max: number) =>
  z
    .strictObject({
      ar: z.string().trim().min(1).max(max).optional(),
      en: z.string().trim().min(1).max(max).optional(),
    })
    .refine((text) => text.ar !== undefined || text.en !== undefined);
const distinctIds = (items: readonly Readonly<{ id: string }>[]): boolean =>
  new Set(items.map((item) => item.id)).size === items.length;
const quizQuestion = z
  .strictObject({
    id: itemId,
    text: organizerText(300),
    choices: z
      .array(z.strictObject({ id: itemId, text: organizerText(120) }))
      .min(2)
      .max(6),
    right: itemId,
  })
  .refine(
    (question) =>
      distinctIds(question.choices) &&
      question.choices.some((choice) => choice.id === question.right),
  );
/** One survey question (ADR-198): a choice (2 to 10), a rating from 1 to 5, or short text; required unless said not. */
const surveyQuestion = z.discriminatedUnion("kind", [
  z.strictObject({
    id: itemId,
    text: organizerText(300),
    kind: z.literal("choice"),
    required: z.boolean().default(true),
    choices: z
      .array(z.strictObject({ id: itemId, text: organizerText(120) }))
      .min(2)
      .max(10)
      .refine(distinctIds),
  }),
  z.strictObject({
    id: itemId,
    text: organizerText(300),
    kind: z.literal("rating"),
    required: z.boolean().default(true),
  }),
  z.strictObject({
    id: itemId,
    text: organizerText(300),
    kind: z.literal("text"),
    required: z.boolean().default(true),
  }),
]);
/** A link a share quest adds to its message: https only, so no other scheme reaches the share sheet. */
const shareLink = z
  .url({ protocol: /^https$/, normalize: false })
  .max(300)
  .regex(/^https:\/\/\S+$/);
/** Organizer text: at least one language when given (FR-1008). */
const bilingualHint = z
  .strictObject({ ar: hintText, en: hintText })
  .refine((hint) => hint.ar !== undefined || hint.en !== undefined)
  .optional();

/** A game quest's attempts and its cooldown in minutes when they are unlimited (ADR-213); the database holds the same. */
export const GAME_ATTEMPTS = { min: 1, max: 10, default: 1 } as const;
export const GAME_COOLDOWN_MINUTES = { min: 1, max: 1440 } as const;

/** How long a live poll stays open once sent, in minutes (ADR-220); the database holds the same check. */
export const POLL_MINUTES = { min: 1, max: 1440, default: 5 } as const;

/** How many options a live poll may take, and when its results show (FR-240, FR-242). */
export const POLL_CHOICES = ["one", "several"] as const;
export const POLL_RESULTS = ["after_vote", "at_close", "never"] as const;
export type PollChoices = (typeof POLL_CHOICES)[number];
export type PollResults = (typeof POLL_RESULTS)[number];

/**
 * A live poll's block (T-306, ADR-220): one or several choices, when its results show, and how long it stays open once
 * sent. A vote without it is a plain vote, one choice.
 */
const livePoll = z.strictObject({
  choices: z.enum(POLL_CHOICES),
  results: z.enum(POLL_RESULTS),
  minutes: z.number().int().min(POLL_MINUTES.min).max(POLL_MINUTES.max),
});

/** A meet quest's daily cap bounds and default (ADR-210); the database holds the same check. */
export const MEET_DAILY_CAP = { min: 1, max: 50, default: 5 } as const;

/**
 * The quest types the reviewed app can complete (FR-1505: a quest is a type plus a reward plus rules). Each quest task
 * adds its type here, with its config schema and its messages, in the same change that builds the player's side, and
 * widens the database's `quest_type_known` check. Rewards, rules and text stay organizer data; a type never arrives
 * by configuration (ADR-004, ADR-007).
 */
export const QUEST_TYPES = {
  /** The player scans the quest's QR code (T-104 signs it; T-105 completes it). */
  scan_qr: {
    label: "quests.type.scanQr",
    oneTry: false,
    usesQuestQr: true,
    verifications: ["quest_qr", "my_qr", "nfc", "screen_qr", "kiosk"],
    config: z.strictObject({}),
  },
  /** The player types a code shown at the venue (T-105). The code is a secret: never shown to players. */
  enter_code: {
    label: "quests.type.enterCode",
    oneTry: false,
    usesQuestQr: false,
    verifications: [],
    config: z.strictObject({
      code: z
        .string()
        .trim()
        .regex(ENTRY_CODE)
        .transform((code) => code.toUpperCase()),
      /** Where the code is shown, for the organizer's team; optional. */
      hint: bilingualHint,
    }),
  },
  /**
   * The player sends text, a photo, or either (`accepts`, T-301b, FR-204); the team reviews it, or it is approved at once
   * (T-301, ADR-184). Video is never in v1 (FR-1006), and photos need the server's bucket: `unavailableSubmissionKind`
   * names what was asked for that this server cannot take.
   */
  submission: {
    label: "quests.type.submission",
    oneTry: false,
    usesQuestQr: false,
    verifications: [],
    config: z.strictObject({
      // `.or`, not `z.union`: the Hermes guard reads `.union(` as the Set method release Hermes lacks.
      accepts: z
        .tuple([z.literal("text")])
        .or(z.tuple([z.literal("photo")]))
        .or(z.tuple([z.literal("text"), z.literal("photo")]))
        .default(["text"]),
      autoApprove: z.boolean().default(false),
      resubmit: z.boolean().default(false),
    }),
  },
  /**
   * The player picks one of the organizer's options (T-302, FR-207). Options are the organizer's own text, never a
   * player's submission (FR-1629); images wait for storage (ADR-190). One vote per player. With `live` it is a live
   * poll (T-306, FR-239 to FR-242): sent and closed from the dashboard, one or several choices.
   */
  vote: {
    label: "quests.type.vote",
    oneTry: true,
    usesQuestQr: false,
    verifications: [],
    config: z.strictObject({
      options: z
        .array(
          z.strictObject({
            id: itemId,
            text: organizerText(120),
            /** An organizer icon beside the option's text (ADR-190, ADR-829); the text stays and is its name. */
            image: imageIdSchema.optional(),
          }),
        )
        .min(2)
        .max(10)
        .refine(distinctIds),
      live: livePoll.optional(),
    }),
  },
  /**
   * Multiple-choice questions served one at a time, one try each, points per right answer, an optional timer for every
   * question (T-302, FR-208 to FR-210, ADR-191, ADR-192). One attempt per player. The right answers never reach a
   * player before they answer.
   */
  quiz: {
    label: "quests.type.quiz",
    oneTry: true,
    usesQuestQr: false,
    verifications: [],
    config: z.strictObject({
      questions: z.array(quizQuestion).min(1).max(20).refine(distinctIds),
      timerSeconds: z.number().int().min(5).max(300).nullable().default(null),
    }),
  },
  /**
   * A task done in front of staff (T-303, FR-203, ADR-197): only an operator's station scan of the player's My QR, or a
   * manual award, completes it. The quest's description says what to do; the player has nothing to scan.
   */
  challenge: {
    label: "quests.type.challenge",
    oneTry: false,
    usesQuestQr: false,
    verifications: ["my_qr"],
    config: z.strictObject({}),
  },
  /**
   * Questions with no right answer (T-303, FR-214, ADR-198), paid on submit, one response per player. The answers
   * reach only the event's owners and editors, names not shown.
   */
  survey: {
    label: "quests.type.survey",
    oneTry: true,
    usesQuestQr: false,
    verifications: [],
    config: z.strictObject({
      questions: z.array(surveyQuestion).min(1).max(20).refine(distinctIds),
    }),
  },
  /**
   * The player shares the organizer's message through the phone's share sheet and is paid once, with no proof step
   * (T-303, FR-219, FR-220, ADR-034, ADR-199). The event's `shareQuests` switch hides them all.
   */
  share: {
    label: "quests.type.share",
    oneTry: true,
    usesQuestQr: false,
    verifications: [],
    config: z.strictObject({
      message: organizerText(500),
      link: shareLink.optional(),
    }),
  },
  /**
   * Steps in any order, each with its own printed code, paid once when the player has stamped `needed` of them (T-304b,
   * FR-224, ADR-203). The steps live beside the quest (the builder's `steps`), not in its config.
   */
  passport: {
    label: "quests.type.passport",
    oneTry: true,
    usesQuestQr: false,
    verifications: [],
    config: z.strictObject({
      needed: z.number().int().min(1).max(30),
    }),
  },
  /**
   * The player checks in at the quest's place with the phone's position, or scans its quest QR there (T-303b, FR-215,
   * FR-216, ADR-206). A check-in trusts the phone's reported position; the QR is always printed beside it. The place
   * lives beside the quest (the builder's `place`), not in its config. The platform's `locationQuests` switch gates it.
   */
  location: {
    label: "quests.type.location",
    oneTry: false,
    usesQuestQr: true,
    verifications: ["quest_qr"],
    config: z.strictObject({}),
  },
  /**
   * Two players meet: one shows a one-minute meet code from the app, the other scans it, and both are paid (T-303c,
   * FR-212, FR-213, ADR-209, ADR-210). One meeting per pair and quest; `dailyCap` is the most meetings a player is paid
   * for in one event day, the repeat cap the most overall. The event's `meetSomeone` switch hides them all.
   */
  meet: {
    label: "quests.type.meet",
    oneTry: false,
    usesQuestQr: false,
    verifications: [],
    config: z.strictObject({
      dailyCap: z
        .number()
        .int()
        .min(MEET_DAILY_CAP.min)
        .max(MEET_DAILY_CAP.max)
        .default(MEET_DAILY_CAP.default),
    }),
  },
  /**
   * A mini-game on a server-issued round (T-305, FR-1804 to FR-1809, ADR-212, ADR-213): the organizer picks the game
   * and its level; the attempts are a number, or unlimited (`null`) with a cooldown between rounds. Paid once, on the
   * first pass; the server replays every result. The event's `miniGames` switch hides them all.
   */
  game: {
    label: "quests.type.game",
    oneTry: true,
    usesQuestQr: false,
    verifications: [],
    config: z
      .strictObject({
        game: z.enum(GAME_NAMES),
        level: z.enum(GAME_LEVELS),
        attempts: z
          .number()
          .int()
          .min(GAME_ATTEMPTS.min)
          .max(GAME_ATTEMPTS.max)
          .nullable()
          .default(GAME_ATTEMPTS.default),
        cooldownMinutes: z
          .number()
          .int()
          .min(GAME_COOLDOWN_MINUTES.min)
          .max(GAME_COOLDOWN_MINUTES.max)
          .nullable()
          .default(null),
        /** The organizer's art (T-305b): card faces, the puzzle's picture or the falling items; default art otherwise. */
        images: gameImages.optional(),
      })
      .refine((config) => (config.attempts === null) === (config.cooldownMinutes !== null))
      .refine((config) => gameImagesFit(config.game, config.images), { path: ["images"] }),
  },
} as const;

/** The types that may have a place (a pin and a radius, T-303b): the spot types. `location` requires one. */
export const PLACED_QUEST_TYPES: readonly QuestType[] = ["scan_qr", "challenge", "location"];

/** A quest place's radius bounds in metres (ADR-206); the database holds the same check. */
export const PLACE_RADIUS = { min: 20, max: 2000 } as const;

/** An event venue's radius bounds in metres and its default (ADR-207); the database holds the same check. */
export const VENUE_RADIUS = { min: 100, max: 20000, default: 1000 } as const;

/** The most steps a passport may have (ADR-203); the database holds the same cap. */
export const PASSPORT_STEPS_MAX = 30;

/** The longest text a player may write for one survey answer (ADR-198). */
export const SURVEY_TEXT_MAX = 500;

/** The seconds a quiz answer is still taken after its question's time ran out, for the network (ADR-192, Q-157). */
export const QUIZ_GRACE_SECONDS = 2;

/** The base award for one perfect attempt. Quizzes keep their per-answer rate separately (FR-208).
 * A server from before the maximum was added still supplies its original points figure. */
export function questValue(
  quest: Readonly<{ type: string; points: number; quizMaxPoints?: unknown }>,
): number {
  const maximum = quest.quizMaxPoints;
  return quest.type === "quiz" &&
    typeof maximum === "number" &&
    Number.isSafeInteger(maximum) &&
    maximum >= 0
    ? maximum
    : quest.points;
}

/** The longest text a player may send for a submission quest (Q-150). */
export const SUBMISSION_TEXT_MAX = 1000;

/** What a submission quest may accept (T-301b): text, a photo, or either. */
export const SUBMISSION_ACCEPTS = [["text"], ["photo"], ["text", "photo"]] as const;

/**
 * The submission kind a config asks for that this server cannot take: `video` (never in v1, FR-1006), or `photo` when
 * the server has no photo bucket (T-301b); undefined otherwise.
 */
export function unavailableSubmissionKind(
  config: unknown,
  photos = false,
): "photo" | "video" | undefined {
  const accepts =
    typeof config === "object" && config !== null
      ? (config as { accepts?: unknown }).accepts
      : undefined;
  if (!Array.isArray(accepts)) {
    return undefined;
  }
  if (accepts.includes("video")) {
    return "video";
  }
  return !photos && accepts.includes("photo") ? "photo" : undefined;
}

export type QuestType = keyof typeof QUEST_TYPES;

/**
 * How a quest may be verified (FR-301): the player scans the quest's printed QR, staff scan the player's My QR
 * (T-205), the player taps the quest's NFC tag (T-308), or the player scans the code a station shows, which changes
 * every 30 seconds (T-309, FR-314), or the player shows their live code to a kiosk (T-309b, FR-315). A type lists the methods it offers; a quest keeps at least one of them (none for a
 * type that offers none, such as a typed code), NFC only beside the quest QR, its backup (FR-313), and the screen QR
 * never beside the printed one, which would undo the rotation (ADR-240); the kiosk combines with any of them. The
 * database's `quest_verification_known`
 * check holds the same rule.
 */
export type QuestVerification = "quest_qr" | "my_qr" | "nfc" | "screen_qr" | "kiosk";

export const QUEST_TYPE_NAMES = Object.keys(QUEST_TYPES) as QuestType[];

/**
 * The hosts whose `/q/{token}` links are printed quest codes (ADR-116: the dashboard's address). A build may read one
 * more, staging for a demo (the app's `EXPO_PUBLIC_QUEST_CODE_ORIGIN`).
 */
export const QUEST_CODE_HOSTS: readonly string[] = ["questify.nafes.com"];

/** The types whose quests carry a printed quest QR (FR-305): scanned to complete, or as a fallback (FR-216). */
export const QR_QUEST_TYPES = QUEST_TYPE_NAMES.filter((type) => QUEST_TYPES[type].usesQuestQr);

/**
 * The types a refreshing category may hold (T-304c, ADR-204): played again each day or week. The others are played once
 * by design; migration 0046 refuses the mix too.
 */
export const REFRESHING_QUEST_TYPES: readonly QuestType[] = [
  "scan_qr",
  "enter_code",
  "challenge",
  "location",
];

/** Whether a quest is a live poll: a vote with a `live` block (T-306). */
export function isLivePoll(type: string, config: Readonly<Record<string, unknown>>): boolean {
  return type === "vote" && config["live"] !== undefined;
}

export function isQuestType(value: string): value is QuestType {
  return Object.hasOwn(QUEST_TYPES, value);
}

/**
 * A typed entry code as the quest stores it: Arabic-Indic and Persian digits made Western (ADR-018), spaces trimmed,
 * letters upper-case.
 */
export function normalizeEntryCode(typed: string): string {
  return toWesternDigits(typed).trim().toUpperCase();
}

/** A type's config as stored: validated and normalized (an entry code upper-cased), or undefined when it is not one. */
export function parseQuestConfig(
  type: QuestType,
  value: unknown,
): Record<string, unknown> | undefined {
  const result = QUEST_TYPES[type].config.safeParse(value);
  return result.success ? (result.data as Record<string, unknown>) : undefined;
}

/**
 * A quest's verification methods as stored: each one offered by the type, without repeats, in the type's order, and
 * at least one when the type offers any; undefined when the value is not that. Left out (undefined), a new quest gets
 * the type's first method and an existing one keeps its own (`current`).
 */
export function parseVerification(
  type: QuestType,
  value: unknown,
  current?: readonly QuestVerification[],
): QuestVerification[] | undefined {
  const offered: readonly QuestVerification[] = QUEST_TYPES[type].verifications;
  if (value === undefined) {
    return [...(current ?? offered.slice(0, 1))];
  }
  if (!isOfferedList(value, offered)) {
    return undefined;
  }
  const chosen = offered.filter((method) => value.includes(method));
  if (verificationsConflict(chosen)) {
    return undefined;
  }
  return offered.length > 0 && chosen.length === 0 ? undefined : chosen;
}

/** Whether a value is a list whose every item is a method the type offers (an empty list is one). */
export function isOfferedList(
  value: unknown,
  offered: readonly QuestVerification[],
): value is unknown[] {
  return Array.isArray(value) && value.every((item) => offered.includes(item as QuestVerification));
}

/** Whether chosen methods break a pairing rule: NFC needs the quest QR (FR-305), and the screen QR cannot join it. */
export function verificationsConflict(chosen: readonly QuestVerification[]): boolean {
  const hasQuestQr = chosen.includes("quest_qr");
  return (chosen.includes("nfc") && !hasQuestQr) || (chosen.includes("screen_qr") && hasQuestQr);
}
