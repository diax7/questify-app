import type { Member } from "#test/expedition/history";
import { one, type EventRef, type Stage } from "#test/expedition/stage";

/** A prize desk's past: the guide on duty, and prizes reserved, collected or given back, each at its own time. */

type Outcome = "collected" | "cancelled" | "reserved";
export type PastPrize = Readonly<{
  member: Member;
  reward: string;
  at: Date;
  /** What became of it since; a reserved prize is still waiting at the desk. */
  outcome: Outcome;
}>;

const MINUTE = 60_000;

/** A prize bought with points: the reservation, the stock, the points spent, then the desk or the cancellation. */
export async function writePrize(stage: Stage, prize: PastPrize): Promise<void> {
  const { owner, players } = stage;
  const { member, reward, at, outcome } = prize;
  const ended = new Date(at.getTime() + 6 * MINUTE);
  const closed = {
    collected: { status: "handed_over", by: "handover", operator: players.Fahad, at: ended },
    cancelled: { status: "cancelled", by: "player", operator: null, at: ended },
    reserved: { status: "reserved", by: null, operator: null, at: null },
  }[outcome];
  const { rows } = await owner.query<{ id: string; price: number }>(
    `WITH item AS (
       UPDATE reward SET units_out = units_out + $6::int WHERE id = $2 RETURNING id, price
     )
     INSERT INTO redemption (organizer_id, event_id, enrollment_id, reward_id, price, idempotency_key, status, reserved_until,
                             ended_at, ended_by, operator_id, created_at)
     SELECT n.organizer_id, n.event_id, n.id, item.id, item.price, 'past:' || item.id, $4, $3::timestamptz + interval '1 day',
            $5, $7, $8, $3 FROM enrollment n CROSS JOIN item WHERE n.id = $1
     RETURNING id, price`,
    [
      member.enrollment,
      reward,
      at,
      closed.status,
      closed.at,
      outcome === "cancelled" ? 0 : 1,
      closed.by,
      closed.operator,
    ],
  );
  const { id, price } = rows[0]!;
  const spend = (entry: Spend) => writeSpend(stage, member, id, entry);
  await spend({ kind: "redeem", balance: -price, actor: "player", at });
  if (outcome === "cancelled") {
    await spend({ kind: "redeem_return", balance: price, actor: "player", at: ended });
  }
  if (outcome === "collected") {
    await spend({ kind: "handover", balance: 0, actor: "operator", at: ended });
  }
}

type Spend = Readonly<{
  kind: "redeem" | "redeem_return" | "handover";
  balance: number;
  actor: "player" | "operator";
  at: Date;
}>;
const writeSpend = ({ owner, players }: Stage, member: Member, redemption: string, entry: Spend) =>
  owner.query(
    `INSERT INTO ledger_entry (organizer_id, event_id, enrollment_id, kind, score_delta, balance_delta, redemption_id,
                               actor, operator_id, created_at)
     SELECT n.organizer_id, n.event_id, n.id, $2, 0, $3, $4, $5, $6, $7 FROM enrollment n WHERE n.id = $1`,
    [
      member.enrollment,
      entry.kind,
      entry.balance,
      redemption,
      entry.actor,
      entry.actor === "operator" ? players.Fahad : null,
      entry.at,
    ],
  );

/** Fahad joins an event's crew. */
export async function addGuide(stage: Stage, event: EventRef, since: Date): Promise<void> {
  await one<string>(
    stage.owner,
    `INSERT INTO staff_assignment (organizer_id, event_id, player_id, created_at) VALUES ($1, $2, $3, $4) RETURNING id`,
    [event.orgId, event.eventId, stage.players.Fahad, since],
  );
}

/** What players thought of the quests they finished: mostly a thumb up, the same for the same person every time. */
export async function writeThumbs({ owner }: Stage, { eventId }: EventRef): Promise<void> {
  await owner.query(
    `INSERT INTO quest_rating (organizer_id, event_id, quest_id, enrollment_id, thumb, created_at, updated_at)
     SELECT c.organizer_id, c.event_id, c.quest_id, c.enrollment_id,
            CASE WHEN (length(p.username) * 3 + ascii(p.username) + q.position * 5) % 7 = 0 THEN 'down' ELSE 'up' END,
            min(c.created_at) + interval '1 minute', min(c.created_at) + interval '1 minute'
     FROM quest_completion c JOIN enrollment n ON n.id = c.enrollment_id JOIN player p ON p.id = n.player_id
     JOIN quest q ON q.id = c.quest_id
     WHERE c.event_id = $1 AND p.username <> 'Noura' AND (ascii(p.username) + q.position) % 3 <> 0
     GROUP BY c.organizer_id, c.event_id, c.quest_id, c.enrollment_id, p.username, q.position`,
    [eventId],
  );
}
