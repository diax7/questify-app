import type { Category, Quest, QuestsView } from "#src/event/quests-api.ts";

/** When the clock alone changes a quest: it opens, it ends, or its points are no longer doubled. */
function questMoments({ state, opensAt, closesAt, flash, boost }: Quest) {
  if (state === "not_yet") return [opensAt];
  return state === "open" ? [closesAt, flash?.closesAt ?? null, boost?.endsAt ?? null] : [];
}

/** The same for a stage, which also starts again each day or week. */
const stageMoments = ({ opensAt, resetsAt, quests }: Category) => [
  quests.some(({ lock }) => lock === "category_not_started") ? opensAt : null,
  resetsAt,
  ...quests.flatMap(questMoments),
];

/** The event's own next moment: it begins, or it ends. One that is planned no more, or over, has none. */
function eventMoment({ statusNow, startsAt, endsAt }: QuestsView["event"]) {
  if (statusNow === "scheduled") return startsAt;
  return statusNow === "live" ? endsAt : null;
}

/**
 * How long until the clock changes a list of quests, less than nothing when that has happened since it was read; null when
 * it will not. The list never changes on the phone's clock alone: this only says when to ask for it again.
 */
export function nextQuestBoundary({ event, categories }: QuestsView, now: number): number | null {
  const lefts = [eventMoment(event), ...categories.flatMap(stageMoments)]
    .filter((at) => at !== null)
    .map((at) => Date.parse(at) - now)
    .filter((left) => !Number.isNaN(left));
  return lefts.length === 0 ? null : Math.min(...lefts);
}
