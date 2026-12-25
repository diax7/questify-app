import {
  FIRST_BONUS_LIMITS,
  GAME_ATTEMPTS,
  GAME_COOLDOWN_MINUTES,
  MEET_DAILY_CAP,
  PASSPORT_STEPS_MAX,
  PLACE_RADIUS,
  POLL_MINUTES,
  QUEST_FACT_LIMITS,
  QUEST_TYPES,
  isLivePoll,
  parseQuestConfig,
  parseVerification,
  type MessageKey,
  type QuestType,
} from "@questify/shared";
import { isCoordinate, isRadius, pinTyped } from "#src/lib/coordinates.ts";
import { flashWindowValid } from "#src/lib/flash.ts";
import {
  NONE,
  firstOfEach,
  outside,
  range,
  type Found as FoundIn,
  type Limits,
  type Problems,
  type Wrong,
} from "#src/lib/form-problems.ts";
import { isRecord } from "#src/lib/is-record.ts";
import {
  apiParts,
  hasPlace,
  keepsItsWindow,
  type FormStep,
  type QuestDraft,
} from "#src/lib/quests.ts";
import { errorCodeOf } from "#src/lib/sign-in-errors.ts";

/**
 * What is wrong with a quest, field by field, checked with the server's own rules before anything is sent. A quest with no
 * problem here is one the server takes (`quest-problems.test.ts`).
 */

/** The parts a kind has several of; each carries the id its form gave it. */
type Part = "option" | "question" | "choice" | "step";

/** A field of the quest form by its name. */
export type QuestField =
  | "title"
  | "categoryId"
  | "accepts"
  | "code"
  | "message"
  | "link"
  | "needed"
  | "steps"
  | "dailyCap"
  | "game"
  | "attempts"
  | "cooldown"
  | "timer"
  | "pollMinutes"
  | "points"
  | "repeatCap"
  | "opensAt"
  | "closesAt"
  | "minutes"
  | "mapLink"
  | "lat"
  | "lng"
  | "radius"
  | "verification"
  | "itemId"
  | "flash"
  | "firstBonusPoints"
  | "firstBonusSlots"
  | `${Part}:${string}`;

export type QuestProblems = Problems<QuestField>;

type Found = FoundIn<QuestField>;
type Text = Readonly<{ ar?: string; en?: string }>;
type Item = Readonly<{ id: string; text: Text }>;
type Question = Item & Readonly<{ kind?: string; choices?: readonly Item[] }>;

const POINTS: Limits = { min: 0, max: 100_000 };
const REPEATS: Limits = { min: 1, max: 100 };
const TIMER: Limits = { min: 5, max: 300 };

const isBlank = (text: Text | undefined): boolean =>
  (text?.ar ?? "").trim() === "" && (text?.en ?? "").trim() === "";

const listOf = <One>(value: unknown): readonly One[] => (Array.isArray(value) ? value : []);

/** Every one of a list that has no words yet. */
const unwritten = (part: Part, says: MessageKey, items: readonly Item[]): Found =>
  items.filter(({ text }) => isBlank(text)).map(({ id }) => [`${part}:${id}`, { says }]);

const written = (questions: readonly Question[]): Found =>
  questions.flatMap((question) => [
    ...unwritten("question", "editors.wrong.question", [question]),
    ...unwritten("choice", "editors.wrong.choice", listOf<Item>(question.choices)),
  ]);

const CODE = /^[A-Za-z0-9]{4,32}$/;
const codeOf = ({ config }: QuestDraft): Found =>
  typeof config["code"] === "string" && CODE.test(config["code"].trim())
    ? NONE
    : [["code", { says: "quests.field.codeHint" }]];

function voteOf({ config }: QuestDraft): Found {
  const live = config["live"];
  return [
    ...unwritten("option", "editors.wrong.choice", listOf<Item>(config["options"])),
    ...(isRecord(live) ? range("pollMinutes", live["minutes"], POLL_MINUTES) : NONE),
  ];
}

function quizOf({ config }: QuestDraft): Found {
  const timer = config["timerSeconds"] ?? null;
  return [
    ...written(listOf<Question>(config["questions"])),
    ...(timer === null ? NONE : range("timer", timer, TIMER)),
  ];
}

const surveyOf = ({ config }: QuestDraft): Found => written(listOf<Question>(config["questions"]));

function shareOf({ config }: QuestDraft): Found {
  const { message, link } = config;
  const reads = link === undefined || parseQuestConfig("share", { message: { en: "-" }, link });
  return [
    ...(isBlank(message as Text | undefined)
      ? ([["message", { says: "editors.wrong.message" }]] as const)
      : NONE),
    ...(reads === undefined ? ([["link", { says: "editors.wrong.link" }]] as const) : NONE),
  ];
}

function passportOf({ config }: QuestDraft): Found {
  const steps = listOf<FormStep>(config["steps"]);
  if (steps.length === 0 || steps.length > PASSPORT_STEPS_MAX) {
    return [["needed", { says: "quests.invalid.steps" }]];
  }
  return [
    ...unwritten("step", "editors.wrong.step", steps),
    ...range("needed", config["needed"], { min: 1, max: steps.length }),
  ];
}

/** A day can never hold more meetings than the whole quest (ADR-210). */
function meetOf({ config, repeatCap }: QuestDraft): Found {
  const day = range("dailyCap", config["dailyCap"], MEET_DAILY_CAP);
  return day.length > 0 || typeof repeatCap !== "number" || Number(config["dailyCap"]) <= repeatCap
    ? day
    : [["repeatCap", { says: "editors.wrong.belowDay" }]];
}

const gameOf = ({ config }: QuestDraft): Found =>
  config["attempts"] === null
    ? range("cooldown", config["cooldownMinutes"], GAME_COOLDOWN_MINUTES)
    : range("attempts", config["attempts"] ?? GAME_ATTEMPTS.default, GAME_ATTEMPTS);

/** What each kind asks for of its own. */
const OF_KIND: Readonly<Partial<Record<QuestType, (draft: QuestDraft) => Found>>> = {
  enter_code: codeOf,
  vote: voteOf,
  quiz: quizOf,
  survey: surveyOf,
  share: shareOf,
  passport: passportOf,
  meet: meetOf,
  game: gameOf,
};

const firstOf = (part: Part, value: unknown, otherwise: QuestField): QuestField => {
  const [first] = listOf<Item>(value);
  return first === undefined ? otherwise : `${part}:${first.id}`;
};

/** One text for each kind, for a refusal that names none of its fields, and the field it stands under (OD-32). */
export function kindProblem({ type, config }: Pick<QuestDraft, "type" | "config">): QuestProblems {
  const under: Readonly<Partial<Record<QuestType, readonly [QuestField, MessageKey]>>> = {
    enter_code: ["code", "quests.field.codeHint"],
    submission: ["accepts", "editors.wrong.submission"],
    vote: [firstOf("option", config["options"], "title"), "editors.wrong.vote"],
    quiz: [firstOf("question", config["questions"], "title"), "editors.wrong.quiz"],
    survey: [firstOf("question", config["questions"], "title"), "editors.wrong.survey"],
    share: ["message", "editors.wrong.share"],
    passport: ["needed", "editors.wrong.passport"],
    meet: ["dailyCap", "editors.wrong.meet"],
    game: ["game", "editors.wrong.game"],
  };
  const [field, says] = under[type] ?? (["verification", "quests.invalid.verification"] as const);
  return { [field]: { says } };
}

/** What the kind's own rules still refuse, once every field of it reads right. */
function restOf(draft: QuestDraft): Found {
  const { config } = apiParts(draft);
  if (parseQuestConfig(draft.type, config) === undefined) {
    return Object.entries(kindProblem(draft)) as unknown as Found;
  }
  return parseVerification(draft.type, draft.verification) === undefined
    ? [["verification", { says: "quests.invalid.verification" }]]
    : NONE;
}

function kindOf(draft: QuestDraft): Found {
  const own = OF_KIND[draft.type]?.(draft) ?? NONE;
  return own.length > 0 ? own : restOf(draft);
}

const basicsOf = ({ titleAr, titleEn, points, type, repeatCap }: QuestDraft): Found => [
  ...(isBlank({ ar: titleAr, en: titleEn })
    ? ([["title", { says: "quests.invalid.title" }]] as const)
    : NONE),
  ...range("points", points, POINTS),
  ...(QUEST_TYPES[type].oneTry ? NONE : range("repeatCap", repeatCap, REPEATS)),
];

/** A shown flash quest needs both its times; a live poll is never one. */
function flashOf(draft: QuestDraft): Found {
  if (isLivePoll(draft.type, draft.config)) {
    return [["flash", { says: "quests.invalid.flash" }]];
  }
  if (draft.flashRunning || flashWindowValid(draft)) {
    return NONE;
  }
  return [[draft.opensAt === "" ? "opensAt" : "closesAt", { says: "quests.invalid.flashWindow" }]];
}

/** Hours somebody typed before their quest got a clock of its own are not sent, and nothing is said of them. */
function timesOf(draft: QuestDraft): Found {
  const { opensAt, closesAt, flash } = draft;
  const asked = !keepsItsWindow(draft) && opensAt !== "" && closesAt !== "";
  if (asked && closesAt <= opensAt) {
    return [["closesAt", { says: "quests.invalid.closesAt" }]];
  }
  return flash ? flashOf(draft) : NONE;
}

const factsOf = ({ minutes }: QuestDraft): Found =>
  minutes.trim() === "" ? NONE : range("minutes", Number(minutes), QUEST_FACT_LIMITS.minutes);

/** A pin is both its numbers and a circle around it; only a check-in cannot be without one. */
function pinOf(draft: QuestDraft): Found {
  const { type, placeLat, placeLng, placeRadius } = draft;
  if (!hasPlace(type) || (type !== "location" && !pinTyped(placeLat, placeLng))) {
    return NONE;
  }
  return [
    ...(isCoordinate(placeLat, 90) ? NONE : ([["lat", { says: "editors.wrong.lat" }]] as const)),
    ...(isCoordinate(placeLng, 180) ? NONE : ([["lng", { says: "editors.wrong.lng" }]] as const)),
    ...(isRadius(placeRadius, PLACE_RADIUS.min, PLACE_RADIUS.max)
      ? NONE
      : ([["radius", outside(PLACE_RADIUS)]] as const)),
  ];
}

/** The bonus for the first players: never for fewer than already have it. */
function bonusOf(draft: QuestDraft): Found {
  if (!draft.firstBonusOn) {
    return NONE;
  }
  const { points, slots } = FIRST_BONUS_LIMITS;
  const given = draft.firstBonusSaved?.given ?? 0;
  return [
    ...range("firstBonusPoints", draft.firstBonusPoints, points),
    ...range("firstBonusSlots", draft.firstBonusSlots, {
      min: Math.max(slots.min, given),
      max: slots.max,
    }),
  ];
}

/** Every field of the draft the server would refuse, with what to say under it; the first text of a field stands. */
export function questProblems(draft: QuestDraft): QuestProblems {
  const found = [basicsOf, kindOf, timesOf, factsOf, pinOf, bonusOf].flatMap((check) =>
    check(draft),
  );
  return firstOfEach(found);
}

/** The field of the form each name of the server stands for, with what is said there. */
const SERVER_FIELDS: Readonly<Record<string, readonly [QuestField, MessageKey]>> = {
  title: ["title", "quests.invalid.title"],
  points: ["points", "quests.invalid.points"],
  opensAt: ["opensAt", "quests.invalid.opensAt"],
  closesAt: ["closesAt", "quests.invalid.closesAt"],
  flashWindow: ["closesAt", "quests.invalid.flashWindow"],
  verification: ["verification", "quests.invalid.verification"],
  place: ["lat", "quests.place.invalid"],
  flash: ["flash", "quests.invalid.flash"],
  flashLaunched: ["flash", "quests.invalid.flashLaunched"],
  dailyCap: ["dailyCap", "editors.wrong.meet"],
  needed: ["needed", "quests.invalid.needed"],
  steps: ["needed", "quests.invalid.steps"],
  categoryId: ["categoryId", "quests.invalid.categoryId"],
  refresh: ["categoryId", "quests.invalid.refresh"],
};

type Details = Readonly<Record<string, unknown>>;

const belowGiven = ({ given }: Details): Wrong =>
  typeof given === "number"
    ? outside({ min: given, max: FIRST_BONUS_LIMITS.slots.max })
    : { says: "quests.invalid.firstBonus" };

/** The refusals with a code of their own that are about one field. */
const SERVER_CODES: Readonly<Record<string, (details: Details) => QuestProblems>> = {
  below_given: (details) => ({ firstBonusSlots: belowGiven(details) }),
  first_bonus_paid: () => ({ firstBonusPoints: { says: "editors.wrong.bonusGiven" } }),
  invalid_first_bonus: ({ field }) =>
    field === "slots"
      ? { firstBonusSlots: { says: "quests.invalid.firstBonus" } }
      : { firstBonusPoints: { says: "quests.invalid.firstBonus" } },
};

/** What the server's refusal says about the fields of this form; undefined when it is about none of them. */
export function refusedQuest(
  body: unknown,
  draft: Pick<QuestDraft, "type" | "config">,
): QuestProblems | undefined {
  const code = errorCodeOf(body) ?? "";
  const said = isRecord(body) ? body["details"] : undefined;
  const details = isRecord(said) ? said : {};
  if (code !== "invalid_quest") {
    return SERVER_CODES[code]?.(details);
  }
  if (details["field"] === "config") {
    return kindProblem(draft);
  }
  const known = SERVER_FIELDS[String(details["field"])];
  return known === undefined ? undefined : { [known[0]]: { says: known[1] } };
}

/** Why a quest cannot stand in the stage it was carried into; undefined for a refusal that is not about the stage. */
export const refusedMove = (body: unknown): MessageKey | undefined =>
  refusedQuest(body, { type: "scan_qr", config: {} })?.categoryId?.says;
