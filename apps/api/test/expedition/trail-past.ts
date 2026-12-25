import { addGuide, writePrize, writeThumbs } from "#test/expedition/desk";
import { historyOf, type Member } from "#test/expedition/history";
import type { PlayerName } from "#test/expedition/people";
import type { Stage } from "#test/expedition/stage";
import type { Trail } from "#test/expedition/trail";
import type { QuestKey } from "#test/expedition/trail-content";
import { DIARY, MEETINGS } from "#test/expedition/trail-diary";
import { ERRANDS, revealSecret, writeSeats } from "#test/expedition/trail-errands";
import { openTable, writeMeeting, writePlay } from "#test/expedition/trail-plays";

/** What is written at one moment; the moments run in order. */
type Moment = Readonly<{ at: Date; write: () => Promise<void> }>;

/** Yesterday's opening evening, as shares of it: the gates open at 16:00 and the last plays are before midnight. */
const EVENING = { from: "16:10", to: "23:40" } as const;

export type TrailMembers = ReadonlyMap<PlayerName, Member>;

/**
 * The two days so far, from the diary: every player's plays spread over the evening or the day at their own pace, sorted,
 * and written oldest first.
 */
export async function writeTrailPast(stage: Stage, trail: Trail): Promise<TrailMembers> {
  const { clock } = stage;
  const opening = clock.at(-1, EVENING.from).getTime();
  const evening = clock.at(-1, EVENING.to).getTime() - opening;
  const yesterday = (share: number): Date => new Date(opening + share * evening);
  const history = historyOf(stage, trail, { streak: true, streakBonus: 10 });
  const table = await openTable(stage, trail, history);
  const members = new Map<PlayerName, Member>();
  const member = (name: PlayerName): Member => {
    const found = members.get(name);
    if (found === undefined) throw new Error(`${name} has not joined the trail yet`);
    return found;
  };

  const moments: Moment[] = [];
  for (const [line, [name, via, first, second]] of DIARY.entries()) {
    const finished = new Set<QuestKey>();
    // Everyone starts a little after the player before them and walks at their own pace.
    const start = 0.02 + (line * 0.35) / DIARY.length;
    const days = [
      { steps: first, moment: yesterday },
      { steps: second, moment: clock.today },
    ];
    const joined = first.length > 0 ? yesterday(start - 0.015) : clock.today(start - 0.015);
    moments.push({
      at: joined,
      write: async () => void members.set(name, await history.join(name, joined, via)),
    });
    for (const { steps, moment } of days) {
      for (const [index, step] of steps.entries()) {
        const at = moment(start + ((index + 0.5) * (0.96 - start)) / steps.length);
        moments.push({
          at,
          write: async () => {
            if (step.quest === "palms") await revealSecret(stage, trail, member(name), at);
            await writePlay(table, { at, member: member(name), step }, finished);
          },
        });
      }
    }
  }
  const momentOf = (day: "yesterday" | "today", share: number) =>
    day === "today" ? clock.today(share) : yesterday(share);
  const met = new Map<string, number>();
  for (const [day, share, scanner, shown] of MEETINGS) {
    const at = momentOf(day, share);
    moments.push({
      at,
      write: () => writeMeeting(table, at, member(scanner), member(shown), met),
    });
  }
  for (const [day, share, name, reward, outcome] of ERRANDS) {
    const at = momentOf(day, share);
    moments.push({
      at,
      write: () =>
        writePrize(stage, { member: member(name), reward: trail.rewards[reward], at, outcome }),
    });
  }
  await addGuide(stage, trail, clock.at(-4, "11:20"));
  for (const { write } of moments.toSorted((a, b) => a.at.getTime() - b.at.getTime())) {
    await write();
  }
  await writeSeats(stage, trail);
  await writeThumbs(stage, trail);
  return members;
}
