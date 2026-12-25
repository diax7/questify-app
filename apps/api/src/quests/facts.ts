import type { QuestDifficulty, QuestFacts } from "@questify/shared";

/** The columns of a quest's four facts (migration 0216), as `quest` holds them and `member_event_quests` answers them. */
export type FactsRow = Readonly<{
  place_ar: string | null;
  place_en: string | null;
  minutes: number | null;
  difficulty: QuestDifficulty | null;
  tip_ar: string | null;
  tip_en: string | null;
}>;

type Words = Readonly<{ ar: string | null; en: string | null }>;
const NO_WORDS: Words = { ar: null, en: null };

export const NO_FACTS: Readonly<QuestFacts> = {
  placeName: null,
  minutes: null,
  difficulty: null,
  tip: null,
};

/** A text in both languages, or null when it has neither. */
export const wordsOf = (ar: string | null, en: string | null): Words | null =>
  ar === null && en === null ? null : { ar, en };

/** What the organizer says of a quest beside its description (ruling R29), each null when not given. */
export const factsOf = (row: FactsRow): Readonly<QuestFacts> => ({
  placeName: wordsOf(row.place_ar, row.place_en),
  minutes: row.minutes,
  difficulty: row.difficulty,
  tip: wordsOf(row.tip_ar, row.tip_en),
});

/** The facts as the values of the six columns, in the order of `FactsRow`. */
export function factValues(facts: Readonly<QuestFacts>): readonly (string | number | null)[] {
  const place = facts.placeName ?? NO_WORDS;
  const tip = facts.tip ?? NO_WORDS;
  return [place.ar, place.en, facts.minutes, facts.difficulty, tip.ar, tip.en];
}

/** The facts as an audit entry keeps them: a text by its language, like the quest's title. */
export function factsAudit(facts: Readonly<QuestFacts>): Record<string, unknown> {
  const place = facts.placeName ?? NO_WORDS;
  const tip = facts.tip ?? NO_WORDS;
  return {
    placeNameAr: place.ar,
    placeNameEn: place.en,
    minutes: facts.minutes,
    difficulty: facts.difficulty,
    tipAr: tip.ar,
    tipEn: tip.en,
  };
}
