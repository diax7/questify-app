import type { PoolClient } from "pg";

type Text = Readonly<{ ar: string | null; en: string | null }>;

/** One of the player's own answers that holds its quest: in review (`waiting`), or refused with no second try. */
export type HeldAnswer = Readonly<{
  submissionId: string;
  questId: string;
  title: Text;
  sentAt: Date;
  /** What it pays when it is approved. */
  points: number;
  waiting: boolean;
}>;

/** The calling player's answers that hold a quest of an event (`own_held_answers`, 0212), those in review first. */
export async function readHeldAnswers(client: PoolClient, eventId: string): Promise<HeldAnswer[]> {
  const { rows } = await client.query<{
    submission_id: string;
    quest_id: string;
    title_ar: string | null;
    title_en: string | null;
    sent_at: Date;
    points: string;
    waiting: boolean;
  }>("SELECT * FROM own_held_answers($1)", [eventId]);
  return rows.map((row) => ({
    submissionId: row.submission_id,
    questId: row.quest_id,
    title: { ar: row.title_ar, en: row.title_en },
    sentAt: row.sent_at,
    points: Number(row.points),
    waiting: row.waiting,
  }));
}

/** What the choice looks at in a quest. */
type Stop = Readonly<{
  id: string;
  flash: Readonly<{ closesAt: Date }> | null;
  meet: Readonly<{ dailyCap: number; today: number }> | null;
}>;

const endOf = (stop: Stop): number => stop.flash?.closesAt.getTime() ?? Number.POSITIVE_INFINITY;

/**
 * The one next quest, for Home, the trail and the celebration alike (ADR-845 point 1): the pinned one, else the flash quest
 * that ends first, else the first in the trail's order. `open` holds the quests open to this player now, in that order.
 * Never one they can do nothing with: an answer of theirs waits for review or was refused for good (`held`), or they had
 * every meeting of the day.
 */
export function nextQuest<Quest extends Stop>(
  open: readonly Quest[],
  pinnedId: string | null,
  held: readonly Pick<HeldAnswer, "questId">[],
): Quest | undefined {
  const shut = new Set(held.map((answer) => answer.questId));
  const free = open.filter(
    (quest) =>
      !shut.has(quest.id) && (quest.meet === null || quest.meet.today < quest.meet.dailyCap),
  );
  const [flash] = free
    .filter((quest) => quest.flash !== null)
    .toSorted((one, other) => endOf(one) - endOf(other));
  return free.find((quest) => quest.id === pinnedId) ?? flash ?? free[0];
}
