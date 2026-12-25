import type { PlayerQuests } from "#src/preview/quests";
import { placeOfPlayer } from "#src/preview/ranking";
import { bothOf, type Sample } from "#src/preview/sample";
import type { PreviewEvent } from "#src/preview/team";
import { toLocalInput } from "#src/time/event-time";

/** What lies behind the sample player in an event: each line of their points, and the recap once it is over. */

/** The lines stand this far apart, the newest just before now. */
const APART_MS = 20 * 60_000;

/** One line for each thing that paid, in the order the quests are listed. */
const linesOf = ({ categories }: PlayerQuests) =>
  categories.flatMap(({ name, bonus, quests }) => [
    ...quests.map(({ id, title, earned }) => ({
      kind: "quest",
      earned,
      title: bothOf(title),
      reason: { type: "quest", questId: id, title },
    })),
    { kind: "bonus", earned: bonus.earned, title: bothOf(name), reason: { type: "bonus" } },
  ]);

/** The player's points record, the newest line first (`GET /v1/events/{id}/activity`). It adds up to their score. */
export function activityBody(event: PreviewEvent, sample: Sample, quests: PlayerQuests) {
  const paid = linesOf(quests).filter(({ earned }) => earned > 0);
  const began = Date.parse(sample.at(event.startsAt));
  const entries = paid.map(({ kind, earned, title, reason }, index) => ({
    id: String(index + 1),
    at: new Date(Math.max(began, sample.now - (paid.length - index) * APART_MS)).toISOString(),
    kind,
    scoreDelta: earned,
    balanceDelta: earned,
    title,
    reason,
    rewardId: null,
    multiplier: null,
    bonusSlots: null,
    streakDays: null,
  }));
  return { entries: entries.sort((a, b) => Number(b.id) - Number(a.id)), nextCursor: null };
}

/** What the player keeps of an event that is over (`GET /v1/events/{id}/recap`), with their place where there is a ranking. */
export function recapBody(
  event: PreviewEvent,
  sample: Sample,
  quests: PlayerQuests,
  ranked: boolean,
) {
  const place = ranked ? placeOfPlayer(sample, quests) : null;
  const began = new Date(sample.at(event.startsAt));
  return {
    event: {
      id: event.id,
      name: bothOf(event.name),
      date: toLocalInput(began, event.timezone).slice(0, 10),
      city: null,
    },
    rank: place === null ? { state: "unranked", value: null } : { state: "final", value: place },
    questsDone: quests.quests.filter((quest) => quest.state === "done").length,
    souvenirs: [],
  };
}
