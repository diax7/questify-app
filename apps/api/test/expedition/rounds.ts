import type { Caller, Owner } from "#test/expedition/client";

/** The jobs a running server does by itself, each done once: none of them run in the app the seed talks to. */

type Round = Readonly<{ rows: number; more: boolean; failed?: string | number; code?: string }>;
/** A safety stop: a small world is done in a few rounds. */
const MOST_ROUNDS = 200;

/**
 * Finds what is due (a prize ready, a session soon), sends Questify's group messages, and puts every message in its
 * readers' notification centers.
 */
export async function deliverMessages(owner: Owner): Promise<void> {
  await owner.query("SELECT push_due()");
  await runToTheEnd(owner, "group_push_fan");
  await runToTheEnd(owner, "push_fan_out");
  await dateGoalNews(owner);
}

/** Calls one job round after round until it finds nothing more to do. */
async function runToTheEnd(owner: Owner, job: "group_push_fan" | "push_fan_out"): Promise<void> {
  for (let turn = 0; turn < MOST_ROUNDS; turn += 1) {
    const { rows } = await owner.query<{ round: Round }>(`SELECT ${job}() AS round`);
    const round = rows[0]?.round;
    if (round?.failed !== undefined) throw new Error(`${job} failed with ${round.code}`);
    if (round === undefined || (round.rows === 0 && !round.more)) return;
  }
  throw new Error(`${job} did not finish`);
}

/** A goal's step is news from the moment it was reached. */
async function dateGoalNews(owner: Owner): Promise<void> {
  await owner.query(
    `UPDATE notification n SET created_at = r.reached_at FROM notice c, community_reach r
     WHERE c.id = n.notice_id AND c.kind = 'community_step' AND r.step_id = (c.refs->>'step')::uuid`,
  );
}

/** Counts each goal up to now. One turn moves ten minutes on, so an event's second day takes a hundred or so. */
export async function countGoals(owner: Owner): Promise<void> {
  await owner.query(
    `DO $$
     DECLARE goal uuid; counted timestamptz; reached timestamptz;
     BEGIN
       FOR goal IN SELECT community_tick_goals() LOOP
         LOOP
           PERFORM settle_goal(goal);
           SELECT settled_until INTO reached FROM community_goal WHERE id = goal;
           EXIT WHEN reached IS NOT DISTINCT FROM counted;
           counted := reached;
         END LOOP;
       END LOOP;
     END $$`,
  );
  // A step was reached with the play that made it, not when the seed counted.
  await owner.query(
    `UPDATE community_reach r SET reached_at = made.at
     FROM (SELECT s.id, p.at FROM community_step s JOIN LATERAL (
             SELECT c.created_at AS at, row_number() OVER (ORDER BY c.created_at) AS place
             FROM quest_completion c WHERE c.event_id = s.event_id) p ON p.place = s.threshold) made
     WHERE made.id = r.step_id`,
  );
}

type SouvenirRules = Readonly<{ rules: readonly { id: string; targetIds: string[] }[] }>;
/** Switches the event's souvenirs on and hands them to everyone they are for, by the dashboard's own buttons. */
export async function giveOutSouvenirs(team: Caller, url: string): Promise<void> {
  const { rules } = await team<SouvenirRules>("GET", `${url}/souvenirs`);
  for (const { id, targetIds } of rules) {
    await team("POST", `${url}/souvenirs/${id}/activate`, { targetIds });
  }
  // One call hands out for two seconds, which on a busy machine is not everybody.
  for (let turn = 0; turn < MOST_ROUNDS; turn += 1) {
    const { status } = await team<{ status: string }>("POST", `${url}/souvenirs/process`, {});
    if (status === "complete") return;
  }
  throw new Error("the souvenirs did not finish");
}
