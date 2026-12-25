import {
  isLivePoll,
  PLACED_QUEST_TYPES,
  questFactsSchema,
  toLocalInput,
  type Language,
  type QuestDifficulty,
  type QuestType,
  type QuestVerification,
} from "@questify/shared";
import { pinTyped } from "#src/lib/coordinates.ts";
import { itemChoice } from "#src/lib/quest-items.ts";

export type Bilingual = Readonly<{ ar: string | null; en: string | null }>;

/** A quest as the builder API answers it (apps/api/src/quests/routes.ts). */
export type QuestView = Readonly<{
  id: string;
  categoryId: string;
  type: QuestType;
  title: Bilingual;
  description: Bilingual;
  points: number;
  repeatCap: number;
  opensAt: string | null;
  closesAt: string | null;
  visible: boolean;
  position: number;
  config: Readonly<Record<string, unknown>>;
  verification: readonly QuestVerification[];
  /** A passport's steps in order (T-304b); absent for other types. */
  steps?: readonly Readonly<{ id: string; name: Bilingual; position: number }>[];
  /** The quest item its first completion gives (T-304d), or null. */
  itemId: string | null;
  /** Its place on a spot type (T-303b): a pin and a radius in metres; required for a location quest. */
  place: Readonly<{ lat: number; lng: number; radiusM: number }> | null;
  /** When a live poll was sent (T-306); null for a draft and every other quest. */
  pollSentAt: string | null;
  /** Shown to players only inside its window (T-307); absent from an older API. */
  flash?: boolean;
  /** When a flash quest was launched by hand, or null. */
  flashLaunchedAt?: string | null;
  /** Paused from the control room (T-603b); absent from an older API. */
  paused?: boolean;
  /** A skipped step of an in-order category (T-603b); absent from an older API. */
  skipped?: boolean;
  /** Its first-N bonus (T-313), or null; absent from an older API. */
  firstBonus?: SavedFirstBonus | null;
  /** Its four optional facts (ruling R29); absent from an older API. `placeName` is the place in words, `place` the pin. */
  placeName?: Bilingual | null;
  minutes?: number | null;
  difficulty?: QuestDifficulty | null;
  tip?: Bilingual | null;
}>;

/** A first-N bonus as the builder reads it: `locked` once a real player got it (its points stay, ADR-262). */
export type SavedFirstBonus = Readonly<{
  points: number;
  slots: number;
  given: number;
  left: number;
  locked: boolean;
}>;

/** A passport step as the form holds it: `saved` marks one the API already has. */
export type FormStep = Readonly<{
  id: string;
  text: Readonly<{ ar?: string; en?: string }>;
  saved?: boolean;
}>;

/** A passport's steps from the API, as the form holds them inside its config. */
const formSteps = (quest: QuestView): FormStep[] =>
  (quest.steps ?? []).map((step) => ({
    id: step.id,
    saved: true,
    text: {
      ...(step.name.ar === null ? {} : { ar: step.name.ar }),
      ...(step.name.en === null ? {} : { en: step.name.en }),
    },
  }));

type ApiParts = Readonly<{
  config: Readonly<Record<string, unknown>>;
  steps?: readonly Readonly<{ id?: string; name: Readonly<{ ar: string; en: string }> }>[];
}>;

/**
 * What the API takes of a draft's config: a passport's steps live in its form config, but the API takes them beside it
 * (`steps`: a saved step by its id, a new one without).
 */
export function apiParts(draft: QuestDraft): ApiParts {
  if (draft.type !== "passport") {
    return { config: draft.config };
  }
  const { steps, ...config } = draft.config;
  const list = Array.isArray(steps) ? (steps as FormStep[]) : [];
  return {
    config,
    steps: list.map((step) => ({
      ...(step.saved === true ? { id: step.id } : {}),
      name: { ar: step.text.ar ?? "", en: step.text.en ?? "" },
    })),
  };
}

export type CategoryView = Readonly<{
  id: string;
  name: Bilingual;
  position: number;
  /** A category's rules (T-304, FR-231 to FR-235). */
  orderMode: "any" | "in_order";
  opensAt: string | null;
  unlockAfter: string | null;
  completionBonus: number;
  /** How often its quests start again, and whether it stays hidden until found (T-304c, FR-236, FR-237). */
  refresh: "none" | "daily" | "weekly";
  hidden: boolean;
  /** The quest item its bonus gives, once per period (T-304d), or null. */
  itemId: string | null;
  quests: readonly QuestView[];
}>;

/** A stage's rules as short notes, in the order its row shows them. */
export type CategoryRuleNote =
  | Readonly<{ kind: "inOrder" }>
  | Readonly<{ kind: "opens"; at: string }>
  | Readonly<{ kind: "unlockAfter"; name: Bilingual }>
  | Readonly<{ kind: "bonus"; points: number }>
  | Readonly<{ kind: "resets"; refresh: "daily" | "weekly" }>
  | Readonly<{ kind: "hidden" }>;

export function categoryRuleNotes(
  category: CategoryView,
  categories: readonly CategoryView[],
): CategoryRuleNote[] {
  const notes: CategoryRuleNote[] = [];
  if (category.orderMode === "in_order") {
    notes.push({ kind: "inOrder" });
  }
  if (category.opensAt !== null) {
    notes.push({ kind: "opens", at: category.opensAt });
  }
  const first = categories.find((other) => other.id === category.unlockAfter);
  if (first !== undefined) {
    notes.push({ kind: "unlockAfter", name: first.name });
  }
  if (category.completionBonus > 0) {
    notes.push({ kind: "bonus", points: category.completionBonus });
  }
  if (category.refresh !== "none") {
    notes.push({ kind: "resets", refresh: category.refresh });
  }
  if (category.hidden) {
    notes.push({ kind: "hidden" });
  }
  return notes;
}

/** Organizer text in the page's language, else the other one (FR-1008: one is enough). */
export function textFor(text: Bilingual, language: Language): string {
  const other = language === "ar" ? text.en : text.ar;
  return text[language] ?? other ?? "";
}

/** What the quest form holds: times as the wall clock in the event's zone, empty when not set. */
export type QuestDraft = Readonly<{
  type: QuestType;
  categoryId: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  points: number;
  repeatCap: number;
  opensAt: string;
  closesAt: string;
  visible: boolean;
  config: Readonly<Record<string, unknown>>;
  /** How it is verified (FR-301); a type that offers no method has none. */
  verification: readonly QuestVerification[];
  /** The quest item it gives (T-304d); empty for none. */
  itemId: string;
  /** The place as typed (T-303b); both pin numbers empty means no place. The radius starts at its default. */
  placeLat: string;
  placeLng: string;
  placeRadius: string;
  /** Whether it is a live poll already sent (T-306): its live setting, choices and minutes stay. Never sent to the API. */
  pollSent: boolean;
  /** A flash quest (T-307): shown only inside its window; a draft without times is launched from the list. */
  flash: boolean;
  /** Whether a flash quest was launched or its window started: it stays one and its window is kept. Never sent. */
  flashRunning: boolean;
  /** The first-N bonus as typed (T-313): on or off, its points and how many players. */
  firstBonusOn: boolean;
  firstBonusPoints: number;
  firstBonusSlots: number;
  /** What the API holds of it (given, left, locked), or null for none. Never sent. */
  firstBonusSaved: SavedFirstBonus | null;
  /** Set by Stop the bonus: the save sends `{stop: true}` (N becomes the number given, counted by the server). */
  firstBonusStop: boolean;
  /** The four facts a player reads before starting (ruling R29); an empty one is not shown. */
  placeNameAr: string;
  placeNameEn: string;
  minutes: string;
  difficulty: QuestDifficulty | "";
  tipAr: string;
  tipEn: string;
}>;

/** The radius a new place starts with, in metres: a doorway-sized circle. */
export const DEFAULT_PLACE_RADIUS = 100;

/** Whether this type may carry a place (the spot types, T-303b). */
export const hasPlace = (type: QuestType): boolean => PLACED_QUEST_TYPES.includes(type);

export function blankQuest(categoryId: string): QuestDraft {
  return {
    type: "scan_qr",
    categoryId,
    titleAr: "",
    titleEn: "",
    descriptionAr: "",
    descriptionEn: "",
    points: 10,
    repeatCap: 1,
    opensAt: "",
    closesAt: "",
    visible: true,
    config: {},
    verification: ["quest_qr"],
    itemId: "",
    placeLat: "",
    placeLng: "",
    placeRadius: String(DEFAULT_PLACE_RADIUS),
    pollSent: false,
    flash: false,
    flashRunning: false,
    firstBonusOn: false,
    firstBonusPoints: 10,
    firstBonusSlots: 10,
    firstBonusSaved: null,
    firstBonusStop: false,
    placeNameAr: "",
    placeNameEn: "",
    minutes: "",
    difficulty: "",
    tipAr: "",
    tipEn: "",
  };
}

/** Whether a flash quest was launched by hand or its shown window has started: it stays one (T-307). */
const flashIsRunning = (quest: QuestView): boolean =>
  quest.flash === true &&
  ((quest.flashLaunchedAt ?? null) !== null ||
    (quest.visible && quest.opensAt !== null && Date.parse(quest.opensAt) <= Date.now()));

/** The place as typed text: both pin numbers are empty without one, and the radius starts at its default. */
function placeFieldsOf(
  quest: QuestView,
): Pick<QuestDraft, "placeLat" | "placeLng" | "placeRadius"> {
  return {
    placeLat: quest.place === null ? "" : String(quest.place.lat),
    placeLng: quest.place === null ? "" : String(quest.place.lng),
    placeRadius: String(quest.place?.radiusM ?? DEFAULT_PLACE_RADIUS),
  };
}

/** The first-N bonus as the form holds it: on when the API has one, otherwise the defaults. */
function firstBonusFieldsOf(
  quest: QuestView,
): Pick<
  QuestDraft,
  "firstBonusOn" | "firstBonusPoints" | "firstBonusSlots" | "firstBonusSaved" | "firstBonusStop"
> {
  return {
    // One that was stopped, or has all been given, gives nothing any more.
    firstBonusOn: (quest.firstBonus?.left ?? 0) > 0,
    firstBonusPoints: quest.firstBonus?.points ?? 10,
    firstBonusSlots: quest.firstBonus?.slots ?? 10,
    firstBonusSaved: quest.firstBonus ?? null,
    firstBonusStop: false,
  };
}

/** Both languages of a text as the form holds them, a missing one empty. */
const typedWords = (words: Bilingual | null) => ({ ar: words?.ar ?? "", en: words?.en ?? "" });

/** The four facts as the form holds them; one this version does not know reads as not given. */
function factFieldsOf(
  quest: QuestView,
): Pick<QuestDraft, "placeNameAr" | "placeNameEn" | "minutes" | "difficulty" | "tipAr" | "tipEn"> {
  const facts = questFactsSchema.parse(quest);
  const [place, tip] = [typedWords(facts.placeName), typedWords(facts.tip)];
  return {
    placeNameAr: place.ar,
    placeNameEn: place.en,
    minutes: facts.minutes === null ? "" : String(facts.minutes),
    difficulty: facts.difficulty ?? "",
    tipAr: tip.ar,
    tipEn: tip.en,
  };
}

export function questDraftOf(quest: QuestView, timeZone: string): QuestDraft {
  const local = (iso: string | null) => (iso === null ? "" : toLocalInput(new Date(iso), timeZone));
  return {
    type: quest.type,
    categoryId: quest.categoryId,
    titleAr: quest.title.ar ?? "",
    titleEn: quest.title.en ?? "",
    descriptionAr: quest.description.ar ?? "",
    descriptionEn: quest.description.en ?? "",
    points: quest.points,
    repeatCap: quest.repeatCap,
    opensAt: local(quest.opensAt),
    closesAt: local(quest.closesAt),
    visible: quest.visible,
    config: quest.type === "passport" ? { ...quest.config, steps: formSteps(quest) } : quest.config,
    verification: quest.verification,
    itemId: quest.itemId ?? "",
    ...placeFieldsOf(quest),
    pollSent: quest.pollSentAt !== null,
    flash: quest.flash === true,
    flashRunning: flashIsRunning(quest),
    ...firstBonusFieldsOf(quest),
    ...factFieldsOf(quest),
  };
}

/** What the save says of the bonus: stop, set, switch off (only one the API holds), or nothing. */
function firstBonusField(draft: QuestDraft): Record<string, unknown> {
  if (draft.firstBonusStop) {
    return { firstBonus: { stop: true } };
  }
  if (draft.firstBonusOn) {
    return { firstBonus: { points: draft.firstBonusPoints, slots: draft.firstBonusSlots } };
  }
  return draft.firstBonusSaved === null ? {} : { firstBonus: null };
}

/** A text the quest may lack: null while neither language is written. */
export const wordsOrNull = (ar: string, en: string): Readonly<{ ar: string; en: string }> | null =>
  ar.trim() === "" && en.trim() === "" ? null : { ar, en };

const factsOf = (draft: QuestDraft): Record<string, unknown> => ({
  placeName: wordsOrNull(draft.placeNameAr, draft.placeNameEn),
  minutes: draft.minutes.trim() === "" ? null : Number(draft.minutes),
  difficulty: draft.difficulty === "" ? null : draft.difficulty,
  tip: wordsOrNull(draft.tipAr, draft.tipEn),
});

/**
 * Whether the window is not the form's: a live poll's is Send's and Close's (T-306), a running flash quest's Launch's and
 * End now's (T-307). The API keeps it, so the form neither asks for one nor sends it.
 */
export const keepsItsWindow = ({ type, config, flashRunning }: QuestDraft): boolean =>
  isLivePoll(type, config) || flashRunning;

const fieldsOf = (draft: QuestDraft): Record<string, unknown> => ({
  categoryId: draft.categoryId,
  title: { ar: draft.titleAr, en: draft.titleEn },
  description: { ar: draft.descriptionAr, en: draft.descriptionEn },
  points: draft.points,
  repeatCap: draft.repeatCap,
  flash: draft.flash,
  ...(keepsItsWindow(draft)
    ? {}
    : {
        opensAt: draft.opensAt === "" ? null : draft.opensAt,
        closesAt: draft.closesAt === "" ? null : draft.closesAt,
        visible: draft.visible,
      }),
  ...apiParts(draft),
  verification: draft.verification,
  itemId: itemChoice(draft.itemId),
  ...(hasPlace(draft.type) ? { place: placeOf(draft) } : {}),
  ...firstBonusField(draft),
  ...factsOf(draft),
});

/** The place the draft holds: null when no pin is typed (a place is a pin and a radius together). */
export function placeOf(draft: QuestDraft): QuestView["place"] {
  return pinTyped(draft.placeLat, draft.placeLng)
    ? {
        lat: Number(draft.placeLat),
        lng: Number(draft.placeLng),
        radiusM: Number(draft.placeRadius),
      }
    : null;
}

/** The body to create a quest: everything, with its type. */
export function createQuestBody(draft: QuestDraft): Record<string, unknown> {
  return { type: draft.type, ...fieldsOf(draft) };
}

/** The body to edit a quest: only what changed (the type never changes). */
export function editQuestBody(draft: QuestDraft, before: QuestDraft): Record<string, unknown> {
  const now = fieldsOf(draft);
  const then = fieldsOf(before);
  return Object.fromEntries(
    Object.entries(now).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(then[key]),
    ),
  );
}
