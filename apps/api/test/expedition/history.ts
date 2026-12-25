import type { Owner } from "#test/expedition/client";
import type { PlayerName } from "#test/expedition/people";
import { one, type EventRef, type Stage } from "#test/expedition/stage";

/**
 * What players did before now. The app dates every play itself, so a past play is written here row for row as its route
 * writes it, with its own time: the completion, the points entry and the XP entry, then the day's streak. Plays go in one
 * after the other, oldest first: the order of the points entries decides who is ahead in a tie.
 */

export type JoinedVia = "code" | "qr" | "link" | "public_list";
export type Member = Readonly<{ name: PlayerName; enrollment: string }>;

export type PastPlay = Readonly<{
  at: Date;
  member: Member;
  quest: string;
  points: number;
  method: string;
  /** What the app would have sent; a type with its own row (a quiz, a wish) names that row. */
  key?: string;
  occurrence?: number;
  /** The operator who scanned the player's code. */
  operator?: string;
  /** The phone it was played on, where that matters. */
  device?: string | undefined;
}>;
type Written = Readonly<{ completion: string; entry: string }>;

type Streak = Readonly<{ day: string; days: number }>;

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
/** The event's day of a moment: Riyadh is 3 hours ahead and the day starts at 04:00, so it is one hour behind UTC. */
const dayOf = (at: Date): string => new Date(at.getTime() - HOUR).toISOString().slice(0, 10);
const dayBefore = (day: string): string =>
  new Date(Date.parse(day) - DAY).toISOString().slice(0, 10);

/** One event's past: who joined and what they played. */
export type EventHistory = Readonly<{
  join: (name: PlayerName, at: Date, via: JoinedVia) => Promise<Member>;
  play: (play: PastPlay) => Promise<Written>;
  /** Points the event adds by itself for a play: a finished stage, or one of a quest's first finishers. */
  bonus: (done: Written, member: Member, at: Date, of: StageBonus | FirstBonus) => Promise<void>;
}>;
type StageBonus = Readonly<{ stage: string; points: number }>;
type FirstBonus = Readonly<{ quest: string; points: number }>;

const PLAY = `
  WITH done AS (
    INSERT INTO quest_completion (organizer_id, event_id, enrollment_id, quest_id, occurrence, method, idempotency_key,
                                  created_at, device_id)
    SELECT n.organizer_id, n.event_id, n.id, $2, $3, $4, $5, $6, $9 FROM enrollment n WHERE n.id = $1
    RETURNING id, organizer_id, event_id, enrollment_id, quest_id, created_at
  ), paid AS (
    INSERT INTO ledger_entry (organizer_id, event_id, enrollment_id, kind, score_delta, balance_delta, completion_id,
                              quest_id, actor, operator_id, created_at)
    SELECT organizer_id, event_id, enrollment_id, 'quest', $7::bigint, $7::bigint, id, quest_id,
           CASE WHEN $8::uuid IS NULL THEN 'player' ELSE 'operator' END, $8::uuid, created_at FROM done
    RETURNING id, enrollment_id, quest_id, created_at
  ), learned AS (
    INSERT INTO xp_entry (player_id, delta, source, ledger_entry_id, quest_id, created_at)
    SELECT n.player_id, quest_xp(), 'quest', p.id, p.quest_id, p.created_at
    FROM paid p JOIN enrollment n ON n.id = p.enrollment_id
    ON CONFLICT DO NOTHING RETURNING id, player_id, delta
  )
  SELECT done.id AS completion, paid.id AS entry, learned.id AS xp, learned.player_id, learned.delta
  FROM done CROSS JOIN paid LEFT JOIN learned ON true`;

async function writePlay(owner: Owner, play: PastPlay): Promise<Written> {
  const { rows } = await owner.query<
    Written & Readonly<{ xp: string | null; player_id: string; delta: number }>
  >(PLAY, [
    play.member.enrollment,
    play.quest,
    play.occurrence ?? 1,
    play.method,
    play.key ?? `past:${play.quest}:${play.occurrence ?? 1}`,
    play.at,
    play.points,
    play.operator ?? null,
    play.device ?? null,
  ]);
  const row = rows[0]!;
  // The XP board's month and the level come from the entry just written, so they carry the play's own month.
  if (row.xp !== null) {
    await owner.query("SELECT xp_apply($1, $2, $3)", [row.player_id, row.xp, row.delta]);
  }
  return row;
}

/** An event's own streak: one row a day with the day's first play, and the bonus from the second day on. */
async function writeStreakDay(
  owner: Owner,
  play: PastPlay,
  done: Written,
  { day, days }: Streak,
  bonus: number,
): Promise<void> {
  await owner.query(
    `WITH paid AS (
       INSERT INTO ledger_entry (organizer_id, event_id, enrollment_id, kind, score_delta, balance_delta, completion_id,
                                 quest_id, actor, created_at)
       SELECT n.organizer_id, n.event_id, n.id, 'streak', $6::bigint, $6::bigint, $2, $3, 'system', $7
       FROM enrollment n WHERE n.id = $1 AND $6::bigint > 0 AND $5::int > 1
       RETURNING id
     )
     INSERT INTO event_streak_day (enrollment_id, day, organizer_id, event_id, days, completion_id, entry_id, created_at)
     SELECT n.id, $4::date, n.organizer_id, n.event_id, $5::int, $2, (SELECT id FROM paid), $7
     FROM enrollment n WHERE n.id = $1`,
    [play.member.enrollment, done.completion, play.quest, day, days, bonus, play.at],
  );
}

const STAGE_BONUS = `
  WITH paid AS (
    INSERT INTO ledger_entry (organizer_id, event_id, enrollment_id, kind, score_delta, balance_delta, category_id, actor,
                              bonus_period, created_at)
    SELECT n.organizer_id, n.event_id, n.id, 'bonus', $4::bigint, $4::bigint, $3, 'system', '-infinity', $5
    FROM enrollment n WHERE n.id = $1 RETURNING id, organizer_id, event_id, enrollment_id, category_id, created_at
  )
  INSERT INTO category_bonus (organizer_id, event_id, enrollment_id, category_id, completion_id, entry_id, created_at)
  SELECT organizer_id, event_id, enrollment_id, category_id, $2, id, created_at FROM paid`;

const FIRST_BONUS = `
  WITH paid AS (
    INSERT INTO ledger_entry (organizer_id, event_id, enrollment_id, kind, score_delta, balance_delta, completion_id,
                              quest_id, actor, created_at)
    SELECT n.organizer_id, n.event_id, n.id, 'first_bonus', $4::bigint, $4::bigint, $2, $3, 'system', $5
    FROM enrollment n WHERE n.id = $1 RETURNING id, enrollment_id, created_at
  )
  UPDATE quest_bonus_slot s SET completion_id = $2, entry_id = paid.id, enrollment_id = paid.enrollment_id,
                                claimed_at = paid.created_at
  FROM paid WHERE s.quest_id = $3
    AND s.place = (SELECT min(f.place) FROM quest_bonus_slot f WHERE f.quest_id = $3 AND f.completion_id IS NULL)`;

/** `streakBonus` is what the event pays each day from the second one in a row; an event of one day has no streak. */
export function historyOf(
  { owner, players }: Stage,
  event: EventRef,
  { streak, streakBonus = 0 }: Readonly<{ streak: boolean; streakBonus?: number }>,
): EventHistory {
  const streaks = new Map<string, Streak>();
  return {
    join: async (name, at, via) => ({
      name,
      enrollment: await one<string>(
        owner,
        `INSERT INTO enrollment (organizer_id, event_id, player_id, joined_via, joined_at)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [event.orgId, event.eventId, players[name], via, at],
      ),
    }),
    play: async (play) => {
      const done = await writePlay(owner, play);
      const day = dayOf(play.at);
      const last = streaks.get(play.member.enrollment);
      if (streak && last?.day !== day) {
        const next = { day, days: last?.day === dayBefore(day) ? last.days + 1 : 1 };
        streaks.set(play.member.enrollment, next);
        await writeStreakDay(owner, play, done, next, streakBonus);
      }
      return done;
    },
    bonus: async (done, member, at, of) => {
      const [sql, target] = "stage" in of ? [STAGE_BONUS, of.stage] : [FIRST_BONUS, of.quest];
      await owner.query(sql, [member.enrollment, done.completion, target, of.points, at]);
    },
  };
}

/**
 * Runs `write` with the daily streak's own counter resting: it marks the day a row is written, not the day played. The
 * days are then taken from the plays themselves, for the last ten days (older ones no longer show anywhere).
 */
export async function writingHistory<T>(owner: Owner, write: () => Promise<T>): Promise<T> {
  await owner.query("BEGIN");
  try {
    const kept = await one<object>(
      owner,
      "SELECT value FROM platform_setting WHERE key = 'features' FOR UPDATE",
      [],
    );
    const set = "UPDATE platform_setting SET value = $1 WHERE key = 'features'";
    await owner.query(set, [{ ...kept, dailyStreak: { enabled: false } }]);
    const written = await write();
    await owner.query(set, [kept]);
    await owner.query(
      `INSERT INTO questify_streak_day (player_id, day, created_at)
       SELECT n.player_id, questify_day(l.created_at), min(l.created_at)
       FROM ledger_entry l JOIN enrollment n ON n.id = l.enrollment_id
       WHERE l.kind = 'quest' AND l.created_at > now() - interval '10 days'
       GROUP BY n.player_id, questify_day(l.created_at) ORDER BY min(l.created_at)
       ON CONFLICT DO NOTHING`,
    );
    await owner.query("COMMIT");
    return written;
  } catch (error) {
    await owner.query("ROLLBACK");
    throw error;
  }
}
