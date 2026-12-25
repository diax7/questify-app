import { DEFAULT_TERMS, MESSAGES, NO_OVERRIDES, createTranslator } from "@questify/shared";
import { NO_SPONSORS, lookupOf, type SponsorLookup } from "#src/event/sponsors.ts";
import { withWords } from "#src/i18n/words.ts";
import { aQuest, aStage } from "#src/testing/quests.ts";
import { trailOf, type TrailItem } from "#src/trail/trail-items.ts";

const translate = createTranslator(MESSAGES, NO_OVERRIDES);

/** The part of the screen a trail has in most tests, on a common phone. */
export const VIEW = 600;

const STAGES = ["a", "b", "c"];

/** A sponsor with a banner presents every stage of `aRoad`: its signs are much higher. */
export const PRESENTED: SponsorLookup = lookupOf({
  sponsors: [
    { id: "s", name: { ar: "فوانيس", en: "Lamps" }, tier: "gold", booth: null, banner: "banner" },
  ],
  tags: STAGES.map((targetId) => ({ kind: "category", targetId, sponsorId: "s" })),
});

/** Three stages of four quests, `a0` to `c3`, the first `done` of them finished; `folded` names the stages put away. */
export function aRoad(
  done: number,
  folded: readonly string[] = [],
  {
    words = 1,
    view = VIEW,
    sponsors = NO_SPONSORS,
  }: Readonly<{ words?: number; view?: number; sponsors?: SponsorLookup }> = {},
): readonly TrailItem[] {
  const stages = STAGES.map((stage, at) => ({
    category: aStage(
      stage,
      [0, 1, 2, 3].map((index) =>
        aQuest(`${stage}${index}`, at * 4 + index < done ? { state: "done", done: 1 } : {}),
      ),
    ),
    folded: folded.includes(stage),
  }));
  const next = stages.flatMap(({ category }) => category.quests)[done];
  return trailOf({
    stages,
    nextId: next?.id ?? null,
    open: next === undefined,
    speech: {
      t: withWords((key, params) => translate(key, "en", params), DEFAULT_TERMS, "en"),
      language: "en",
      timeZone: "Asia/Riyadh",
      terms: DEFAULT_TERMS,
      live: [],
      now: 0,
    },
    sponsors,
    width: 354,
    words,
    view,
  });
}

/** The row of a stop, or of the gate at the end. */
export function rowOf(items: readonly TrailItem[], id: string) {
  const item = items.find((one) => one.id === id);
  if (item === undefined || item.kind === "stage") throw new Error(`no stop ${id}`);
  return item.row;
}
