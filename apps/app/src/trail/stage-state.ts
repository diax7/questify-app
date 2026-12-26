import { formatEventTime, formatNumber, joinList, termFor } from "@questify/shared";
import { IDEA_ART } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import type { LineIcon } from "#src/components/Row.tsx";
import type { TagTone } from "#src/components/Tag.tsx";
import { isStageDone } from "#src/event/quest-state.ts";
import {
  categoryNotes,
  categorySummary,
  type Category,
  type CategoryNote,
} from "#src/event/quests-api.ts";
import { resetLabel } from "#src/event/reset.ts";
import { unlockLine } from "#src/event/unlock.ts";
import { textIn } from "#src/i18n/text.ts";
import { presentedBy, type Presenter, type Speech } from "#src/trail/stop-state.ts";

/**
 * What finishing the stage pays, or that it pays double now. `art` missing: the event's own coin. `said` is all of it in full
 * words, since a tag has only room for the coin and the number.
 */
export type Prize = Readonly<{ label: string; tone: TagTone; art?: ArtName; said: string }>;

/** When it starts again, or what it gives besides points: the icon says which. `said` is the same in full words. */
export type StageFact = Readonly<{ icon: LineIcon; words: string; said: string }>;

export type StageView = Readonly<{
  name: string;
  /** Finished by the server's rule: its flag is up. */
  done: boolean;
  /** How many of its lanterns burn, as the header and Home count them. */
  finished: number;
  total: number;
  /** Why none of its quests can be played yet, or null. */
  shut: string | null;
  prize: Prize | null;
  /** Each has a line of its own. */
  facts: readonly StageFact[];
  /** Its points and quests on one line (FR-230). */
  summary: string;
  /** A sponsor presents it (FR-1305). */
  presented: boolean;
  /** All of it in words, for a screen reader. */
  said: string;
}>;

type Notes = Pick<StageView, "shut" | "facts">;

/** A stage's rule in words (T-304). */
function noteText(note: CategoryNote, { t, language, timeZone, now }: Speech): string {
  switch (note.kind) {
    case "community": {
      const unlock = unlockLine(note.note, language, timeZone);
      return t(unlock.key, unlock.values);
    }
    case "opens":
      return t("questsTab.category.opens", {
        time: formatEventTime(new Date(note.at), timeZone, language),
      });
    case "unlockAfter":
      return t("questsTab.category.unlockAfter", { name: textIn(note.name, language) });
    case "bonusItem":
      return t("questsTab.category.bonusItem", { item: textIn(note.name, language) });
    case "resets": {
      const label = resetLabel(note, now, language);
      return t(label.key, label.values);
    }
  }
}

function factOf(note: CategoryNote, speech: Speech): StageFact | null {
  const said = noteText(note, speech);
  if (note.kind === "resets") return { icon: "repeat-outline", words: said, said };
  return note.kind === "bonusItem"
    ? { icon: "gift-outline", words: textIn(note.name, speech.language), said }
    : null;
}

const SHUT: readonly CategoryNote["kind"][] = ["community", "opens", "unlockAfter"];

/** The first reason it is shut, and the facts a sign has a line for. The road itself says that a stage goes in order. */
function notesOf(category: Category, speech: Speech): Notes {
  const notes = categoryNotes(category);
  const reason = notes.find(({ kind }) => SHUT.includes(kind));
  const all = category.quests.length > 0 && category.quests.every((q) => q.state === "locked");
  const locked = all ? speech.t("questsTab.locked") : null;
  return {
    shut: reason === undefined ? locked : noteText(reason, speech),
    facts: notes.map((note) => factOf(note, speech)).filter((fact) => fact !== null),
  };
}

/** Whether playing it pays double now, so something in it can still be played. */
const paysDouble = ({ boost, quests }: Category): boolean =>
  boost !== null && quests.some((quest) => quest.state === "open");

type Bonus = Readonly<{ amount: number; ahead: boolean }>;

/** The bonus a stage still pays, or what its bonus has paid: one that starts again promises it anew each time (FR-236). */
function bonusOf({ points, earned, settled }: Category["bonus"]): Bonus | null {
  if (points > 0 && !settled) return { amount: points, ahead: true };
  return earned > 0 ? { amount: earned, ahead: false } : null;
}

/** The bonus in full words. */
function bonusText({ amount, ahead }: Bonus, { t, language }: Speech): string {
  const key = ahead ? "questsTab.category.bonus" : "questsTab.category.bonusEarned";
  return t(key, { points: formatNumber(amount, language) });
}

function prizeOf(category: Category, speech: Speech): Prize | null {
  const bonus = bonusOf(category.bonus);
  const words = bonus === null ? [] : [bonusText(bonus, speech)];
  if (paysDouble(category)) {
    const label = speech.t("quests.boost.badge");
    const said = joinList([label, ...words], speech.language);
    return { label, tone: "hot", art: IDEA_ART.doublePoints, said };
  }
  if (bonus === null) return null;
  const label = `\u2066+${formatNumber(bonus.amount, speech.language)}\u2069`;
  return { label, tone: bonus.ahead ? "hot" : "good", said: words.join("") };
}

/** A stage as its sign on the trail shows it. */
export function stageOf(category: Category, speech: Speech, sponsor?: Presenter): StageView {
  const { t, language, terms } = speech;
  const { earned, available, finished, total } = categorySummary(category);
  const summary = t("questsTab.summary", {
    currency: termFor(terms.currency, language, available),
    earned: formatNumber(earned, language),
    available: formatNumber(available, language),
    finished,
    total,
  });
  const name = textIn(category.name, language);
  const { shut, facts } = notesOf(category, speech);
  const prize = prizeOf(category, speech);
  const said = [
    name,
    shut,
    summary,
    prize?.said ?? null,
    ...facts.map((fact) => fact.said),
    presentedBy(sponsor, speech),
  ];
  return {
    name,
    done: isStageDone(category),
    finished,
    total,
    shut,
    prize,
    facts,
    summary,
    presented: sponsor !== undefined,
    said: joinList(
      said.filter((part) => part !== null),
      language,
    ),
  };
}

/**
 * Whether a stage has a sign on the road and a head in the list, where an event has so many of them. The only one needs none
 * as long as that would say nothing but its name.
 */
export const isNamed = ({ shut, prize, facts, presented }: StageView, stages: number): boolean =>
  stages > 1 || shut !== null || prize !== null || facts.length > 0 || presented;

/** With this many quests the finished stages start folded, so the road ahead comes first (FR-230). */
const LONG = 20;

/**
 * Whether a stage starts put away under its sign: it is finished, nothing in it can be done once more, and it is not all
 * there is.
 */
export function startsFolded(category: Category, categories: readonly Category[]): boolean {
  const quests = categories.reduce((sum, each) => sum + each.quests.length, 0);
  const again = category.quests.some((quest) => quest.state === "open");
  return categories.length > 1 && quests > LONG && isStageDone(category) && !again;
}
