import type { PlayerName } from "#test/expedition/people";
import { eventUrl, one, type Stage } from "#test/expedition/stage";
import type { Trail } from "#test/expedition/trail";

/**
 * Activity the team should look at: four open flags of four kinds, and one they already cleared. The database raises each
 * from what it saw (a shared phone, a failed phone check, a scan far away, a round too lucky), as it does for real plays.
 */

const SHARED_PHONE = "5a4e0f1c-9d1b-4c55-8a70-6f1d2b3c4d5e";
const ALTERED_PHONE = "c1d2e3f4-0a1b-4c2d-9e3f-405162738495";
/** A brother and sister on one phone, and a phone that fails its check. Their plays carry these. */
export const PHONES: Partial<Record<PlayerName, string>> = {
  Sultana: SHARED_PHONE,
  Meshal08: SHARED_PHONE,
  Khalid_M: ALTERED_PHONE,
};

/** Before the plays: the phone check that failed, so the plays made on it raise their flag. */
export async function checkPhones({ owner, players, clock }: Stage): Promise<void> {
  await owner.query(
    `INSERT INTO device_check (install_id, platform, verdict, reasons, player_id, checked_at)
     VALUES ($1, 'android', 'failed', ARRAY['device'], $2, $3)`,
    [ALTERED_PHONE, players.Khalid_M, clock.at(-1, "16:05")],
  );
}

export async function raiseFlags(stage: Stage, trail: Trail): Promise<void> {
  const { owner, players } = stage;
  // The password typed 14 km from the wadi.
  await owner.query(
    `INSERT INTO completion_position (completion_id, organizer_id, event_id, enrollment_id, accuracy_m, mocked,
                                      venue_distance_m, created_at)
     SELECT c.id, c.organizer_id, c.event_id, c.enrollment_id, 24, false, 14200, c.created_at
     FROM quest_completion c JOIN enrollment n ON n.id = c.enrollment_id WHERE n.player_id = $1 AND c.event_id = $2`,
    [players.Ghada_H, trail.eventId],
  );
  // A memory game won with too many lucky guesses.
  await owner.query(
    `WITH lucky AS (
       UPDATE game_round r SET unlikely = true, result = '{"pairs": 6, "moves": 6, "ms": 14200, "lucky": 5}'
       FROM enrollment n WHERE n.id = r.enrollment_id AND n.player_id = $1 AND r.event_id = $2 RETURNING r.*
     ) SELECT raise_game_flag(r, 'unlikely') FROM game_round r WHERE r.id IN (SELECT id FROM lucky)`,
    [players.Turki_A, trail.eventId],
  );
  // Each was raised by a play, so it carries that play's time and not the seed's.
  await owner.query(
    `UPDATE flag f SET raised_at = seen.at, last_seen_at = seen.at,
                       evidence = CASE f.kind WHEN 'minigame' THEN jsonb_set(f.evidence, '{rounds,0,at}', to_jsonb(seen.at))
                                              ELSE f.evidence END
     FROM (SELECT g.id, max(c.created_at) AS at FROM flag g JOIN quest_completion c ON c.event_id = g.event_id
             AND (c.enrollment_id = g.enrollment_id OR c.device_id = g.device_id) GROUP BY g.id) seen
     WHERE seen.id = f.id`,
  );
  const siblings = await one<string>(
    owner,
    `SELECT f.id FROM flag f JOIN enrollment n ON n.id = f.enrollment_id
     WHERE n.player_id = $1 AND f.event_id = $2 AND f.kind = 'shared_device'`,
    [players.Sultana, trail.eventId],
  );
  const editor = await stage.staffAs("editor");
  await editor("POST", `${eventUrl(trail)}/flags/${siblings}/resolve`, {
    resolution: "cleared",
    note: "أخ وأخته على جوال واحد، تحققنا منهما عند البوابة.",
  });
}
