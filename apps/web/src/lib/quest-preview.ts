import {
  QUEST_TYPE_SWITCHES,
  type PreviewCategory,
  type PreviewQuest,
  type PreviewTeam,
} from "@questify/shared";
import { pinIsValid } from "#src/lib/coordinates.ts";
import {
  apiParts,
  hasPlace,
  placeOf,
  wordsOrNull,
  type FormStep,
  type QuestDraft,
} from "#src/lib/quests.ts";
import { typedText, typedTime } from "#src/lib/typed-preview.ts";

/**
 * The quest somebody writes, as the live phone beside the form shows it: always there and always open, whatever hides or
 * locks it in the event, because what is looked at is this one page of the app (ruling R29).
 */

/** A flash quest is drawn while it runs, all event long: when it will be launched, nobody knows yet. */
const windowOf = (
  { flash, opensAt, closesAt }: QuestDraft,
  { startsAt, endsAt, timezone }: PreviewTeam["event"],
): Pick<PreviewQuest, "opensAt" | "closesAt"> =>
  flash
    ? { opensAt: startsAt, closesAt: endsAt }
    : { opensAt: typedTime(opensAt, timezone), closesAt: typedTime(closesAt, timezone) };

/** A number that is being typed: an emptied box holds none. */
const numberOr = (value: number, otherwise: number): number =>
  Number.isFinite(value) ? value : otherwise;

const pinOf = (draft: QuestDraft): PreviewQuest["place"] =>
  hasPlace(draft.type) && pinIsValid(draft.placeLat, draft.placeLng) ? placeOf(draft) : null;

const minutesOf = ({ minutes }: QuestDraft): number | null => {
  const value = Number(minutes);
  return Number.isInteger(value) && value > 0 ? value : null;
};

/** The extra points for the first players, once both its numbers are there. */
function bonusOf(draft: QuestDraft): PreviewQuest["firstBonus"] {
  const { firstBonusOn, firstBonusPoints, firstBonusSlots, firstBonusSaved } = draft;
  const [points, slots] = [numberOr(firstBonusPoints, 0), numberOr(firstBonusSlots, 0)];
  return firstBonusOn && points > 0 && slots > 0
    ? { points, slots, left: Math.max(0, slots - (firstBonusSaved?.given ?? 0)) }
    : null;
}

/** A live poll is a card over the app while it runs: its page is drawn as the vote it is. */
const configOf = (draft: QuestDraft): Readonly<Record<string, unknown>> => {
  const { live: _live, ...config } = apiParts(draft).config;
  return config;
};

/** The spots of a passport as they are typed; no other kind has any. */
const stepsOf = ({ type, config }: QuestDraft): Pick<PreviewQuest, "steps"> => {
  const steps = config["steps"];
  return type === "passport" && Array.isArray(steps)
    ? {
        steps: (steps as FormStep[]).map(({ id, text }) => ({
          id,
          name: typedText(text.ar ?? "", text.en ?? ""),
        })),
      }
    : {};
};

export function previewQuest(id: string, draft: QuestDraft, team: PreviewTeam): PreviewQuest {
  return {
    id,
    type: draft.type,
    title: typedText(draft.titleAr, draft.titleEn),
    description: typedText(draft.descriptionAr, draft.descriptionEn),
    points: numberOr(draft.points, 0),
    repeatCap: numberOr(draft.repeatCap, 1),
    ...windowOf(draft, team.event),
    visible: true,
    config: configOf(draft),
    ...stepsOf(draft),
    verification: draft.verification,
    place: pinOf(draft),
    flash: draft.flash,
    firstBonus: bonusOf(draft),
    placeName: wordsOrNull(draft.placeNameAr, draft.placeNameEn),
    minutes: minutesOf(draft),
    difficulty: draft.difficulty === "" ? null : draft.difficulty,
    tip: wordsOrNull(draft.tipAr, draft.tipEn),
  };
}

/** A stage as somebody meets it who has come to this quest: found, begun and open. */
const opened = (category: PreviewCategory): PreviewCategory => ({
  ...category,
  hidden: false,
  opensAt: null,
  unlockAfter: null,
  orderMode: "any",
});

const without = (quests: PreviewCategory["quests"], id: string) =>
  quests.filter((quest) => quest.id !== id);

/** The stage with the quest in its place, or at its end when it is new there. */
const holding = (category: PreviewCategory, quest: PreviewQuest): PreviewCategory => ({
  ...opened(category),
  quests: category.quests.some(({ id }) => id === quest.id)
    ? category.quests.map((other) => (other.id === quest.id ? quest : other))
    : [...category.quests, quest],
});

/** What the event switched off is on in the phone, so its page can be seen before it is switched on. */
const switchedOn = (features: PreviewTeam["features"], type: string): PreviewTeam["features"] => {
  const needed = [QUEST_TYPE_SWITCHES[type], "flashQuests"];
  return features.map((feature) =>
    needed.includes(feature.key) ? { ...feature, state: "on" } : feature,
  );
};

/** The event with the quest somebody writes laid over it. */
export function withQuest(team: PreviewTeam, id: string, draft: QuestDraft): PreviewTeam {
  const quest = previewQuest(id, draft, team);
  return {
    ...team,
    features: switchedOn(team.features, draft.type),
    categories: team.categories.map((category) =>
      category.id === draft.categoryId
        ? holding(category, quest)
        : { ...category, quests: without(category.quests, id) },
    ),
  };
}
