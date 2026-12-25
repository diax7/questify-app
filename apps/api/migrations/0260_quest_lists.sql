-- Three answers that said something untrue (order server-after-review, points 12, 13 and 15, and one finding of the
-- review of 0256 to 0259).
--
-- An operator's stations leave out a quest its organizer deleted: a scan at it is refused, so it is no station.
--
-- The player's list of quests counts what a quest and a stage's bonus brought inside the stage's own day or week, as it
-- counts "done" (0046). Until now both sums ran over the whole event, so on the second day a quest of 50 done on both
-- days said 100. A line of the points record belongs to the day of the finish it pays, changes or takes back, not to
-- the time it was written: raising yesterday's points today, or taking them back, leaves today's sum alone. The bonus
-- goes by its own period, as `bonus_settled` does. A stage that never starts again keeps the sums it had. The points
-- record itself, the score and the balance are not touched.
--
-- The same list says which step the team skipped (0097), so that the app counts a stage as the database does.
--
-- A game's answer says `closed` too when the team gave the quest by hand while a round was open. When such a round
-- ended short, it said that a try is left, and the next start was refused, because the quest was done.
--
-- The API of the release before goes on working: it reads all three by the names it knows. No table, index, trigger,
-- policy or right changes.
SET LOCAL lock_timeout = '10s';

-- ================================================================ the stations
-- Last body: 0249. New: `deleted_at`.
CREATE OR REPLACE FUNCTION operator_stations(target_event uuid)
  RETURNS TABLE (quest_id uuid, title_ar text, title_en text, points integer, visible boolean, done_today bigint,
                 done_total bigint, type text, opens_at timestamptz, closes_at timestamptz)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  me uuid := app_player_id();
  assignment staff_assignment%ROWTYPE;
  ev event;
  day_offset interval;
BEGIN
  SELECT * INTO assignment FROM staff_assignment sa WHERE sa.event_id = target_event AND sa.player_id = me;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not an operator of this event' USING ERRCODE = 'OP403';
  END IF;
  SELECT * INTO ev FROM event WHERE id = target_event;
  day_offset := make_interval(hours => ev.day_start_hour);
  RETURN QUERY
  SELECT q.id, q.title_ar, q.title_en, q.points, q.visible,
         count(l.id) FILTER (WHERE ((l.created_at AT TIME ZONE ev.timezone) - day_offset)::date
                                   = ((now() AT TIME ZONE ev.timezone) - day_offset)::date),
         count(l.id),
         q.type, greatest(q.opens_at, c.opens_at), q.closes_at
  FROM quest q
  LEFT JOIN category c ON c.id = q.category_id
  LEFT JOIN ledger_entry l ON l.operator_id = me AND l.quest_id = q.id AND l.kind = 'quest'
  WHERE q.event_id = target_event AND q.deleted_at IS NULL
    AND q.type IN ('scan_qr', 'challenge') AND 'my_qr' = ANY (q.verification)
    AND (NOT EXISTS (SELECT 1 FROM staff_assignment_quest s WHERE s.assignment_id = assignment.id)
         OR q.id IN (SELECT s.quest_id FROM staff_assignment_quest s WHERE s.assignment_id = assignment.id))
  GROUP BY q.id, c.position, c.opens_at
  ORDER BY c.position NULLS LAST, q.position, q.id;
END $$;

-- ================================================================ the members' list
-- Last body: 0252. New: `earned` and `bonus_earned` count from the start of the stage's day or week, and `skipped`. The
-- output changed: DROP and CREATE.
DROP FUNCTION member_event_quests(uuid);
CREATE FUNCTION member_event_quests(target uuid)
  RETURNS TABLE (category_id uuid, category_name_ar text, category_name_en text, category_position integer,
                 quest_id uuid, title_ar text, title_en text, description_ar text, description_en text, type text,
                 points integer, repeat_cap integer, opens_at timestamptz, closes_at timestamptz,
                 quest_position integer, done integer, earned bigint, verification text[], order_mode text,
                 category_opens_at timestamptz, unlock_after uuid, unlock_after_name_ar text,
                 unlock_after_name_en text, completion_bonus integer, bonus_earned bigint, bonus_settled boolean,
                 lock text, steps_done integer, steps_needed integer, refresh text,
                 resets_at timestamptz, item_ar text, item_en text, bonus_item_ar text, bonus_item_en text,
                 place_lat numeric, place_lng numeric, place_radius_m integer, daily_cap integer, met_today integer,
                 game_left integer, game_passed boolean, community_lock jsonb, category_community_lock jsonb,
                 flash_closes_at timestamptz, boost jsonb, first_bonus_points integer, first_bonus_slots integer,
                 first_bonus_place integer, paused boolean, submission_accepts jsonb, place_ar text, place_en text,
                 minutes integer, difficulty text, tip_ar text, tip_en text, live_poll boolean,
                 skipped boolean)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  WITH me AS (
    SELECT n.id, n AS enrolled FROM enrollment n JOIN player p ON p.id = n.player_id
    WHERE n.event_id = target AND n.player_id = app_player_id() AND n.status = 'active' AND p.status = 'active'
  )
  SELECT c.id, c.name_ar, c.name_en, c.position, q.id, q.title_ar, q.title_en, q.description_ar, q.description_en,
         q.type, q.points, q.repeat_cap, q.opens_at, q.closes_at, q.position,
         period_count(me.id, q)
           + (SELECT count(*)::int FROM quiz_attempt a
              WHERE a.enrollment_id = me.id AND a.quest_id = q.id AND a.status = 'finished' AND a.completion_id IS NULL)
           + CASE WHEN q.type = 'game' AND period_count(me.id, q) = 0 AND game_spent(me.id, q) THEN 1 ELSE 0 END,
         (SELECT coalesce(sum(l.score_delta), 0)::bigint FROM ledger_entry l
          LEFT JOIN ledger_entry rv ON l.kind = 'removal' AND rv.id = l.reverses
          WHERE l.enrollment_id = me.id AND l.quest_id = q.id AND l.kind <> 'streak'
            AND rv.kind IS DISTINCT FROM 'streak'
            AND (pd.starts = '-infinity'
                 OR (SELECT f.created_at FROM quest_completion f WHERE f.id = l.completion_id) >= pd.starts)),
         q.verification,
         c.order_mode, c.opens_at, c.unlock_after,
         CASE WHEN sees_category(me.id, u) THEN u.name_ar END,
         CASE WHEN sees_category(me.id, u) THEN u.name_en END,
         c.completion_bonus,
         (SELECT coalesce(sum(l.score_delta), 0)::bigint FROM ledger_entry l
          LEFT JOIN ledger_entry rv ON l.kind = 'removal' AND rv.id = l.reverses
          WHERE l.enrollment_id = me.id AND l.category_id = c.id
            AND coalesce(l.bonus_period, rv.bonus_period) >= pd.starts),
         EXISTS (SELECT 1 FROM category_bonus b
                 WHERE b.enrollment_id = me.id AND b.category_id = c.id AND b.period_start >= pd.starts),
         l.why,
         CASE WHEN q.type = 'passport' THEN (SELECT count(*)::int FROM passport_stamp p
                                             WHERE p.enrollment_id = me.id AND p.quest_id = q.id) END,
         CASE WHEN q.type = 'passport' THEN (q.type_config ->> 'needed')::int END,
         c.refresh,
         category_resets_at(c, e),
         CASE WHEN qi.units_out < qi.stock_total AND NOT EXISTS (
                SELECT 1 FROM quest_completion qc WHERE qc.enrollment_id = me.id AND qc.quest_id = q.id)
              THEN qi.name_ar END,
         CASE WHEN qi.units_out < qi.stock_total AND NOT EXISTS (
                SELECT 1 FROM quest_completion qc WHERE qc.enrollment_id = me.id AND qc.quest_id = q.id)
              THEN qi.name_en END,
         CASE WHEN ci.units_out < ci.stock_total THEN ci.name_ar END,
         CASE WHEN ci.units_out < ci.stock_total THEN ci.name_en END,
         CASE WHEN q.type = 'location' THEN q.place_lat END,
         CASE WHEN q.type = 'location' THEN q.place_lng END,
         CASE WHEN q.type = 'location' THEN q.place_radius_m END,
         CASE WHEN q.type = 'meet' THEN (q.type_config ->> 'dailyCap')::int END,
         CASE WHEN q.type = 'meet' THEN meet_today(me.id, q) END,
         CASE WHEN q.type = 'game' THEN game_left(me.id, q) END,
         CASE WHEN q.type = 'game' THEN (SELECT a.passed FROM game_attempts(me.id, q) a) END,
         community_lock_note(k.step),
         community_lock_note(k.category_step),
         CASE WHEN q.flash THEN q.closes_at END,
         CASE WHEN (cb.running).id IS NOT NULL
              THEN jsonb_build_object('boostId', (cb.running).id, 'multiplier', (cb.running).multiplier,
                                      'endsAt', (cb.running).ends_at) END,
         fb.points, fb.slots,
         CASE WHEN fs.quest_id IS NOT NULL THEN first_bonus_place(fs) END,
         q.paused_at IS NOT NULL,
         CASE WHEN q.type = 'submission' THEN q.type_config -> 'accepts' END,
         CASE WHEN l.why IS NULL THEN q.place_ar END,
         CASE WHEN l.why IS NULL THEN q.place_en END,
         CASE WHEN l.why IS NULL THEN q.minutes END,
         CASE WHEN l.why IS NULL THEN q.difficulty END,
         CASE WHEN l.why IS NULL THEN q.tip_ar END,
         CASE WHEN l.why IS NULL THEN q.tip_en END,
         q.type = 'vote' AND q.type_config ? 'live',
         q.skipped_at IS NOT NULL
  FROM me
  JOIN event e ON e.id = target
  JOIN category c ON c.event_id = target AND sees_category(me.id, c)
  -- where the stage's day or week began, worked out once for each stage; minus infinity when it never starts again
  CROSS JOIN LATERAL (SELECT category_period_start(c, e) AS starts OFFSET 0) pd
  CROSS JOIN LATERAL (SELECT boost_in_force(c.id, me.enrolled, now()) AS running) cb
  LEFT JOIN category u ON u.id = c.unlock_after
  JOIN quest q ON q.category_id = c.id AND q.event_id = target AND q.visible AND flash_shown(q)
  CROSS JOIN LATERAL (SELECT category_community_lock(c.id) AS category_step) kc
  CROSS JOIN LATERAL (SELECT coalesce(
                        (SELECT s.id FROM community_step s
                         WHERE s.unlock_quest_id = q.id
                           AND NOT EXISTS (SELECT 1 FROM community_reach r WHERE r.step_id = s.id)),
                        kc.category_step) AS step, kc.category_step) k
  -- worked out once for each quest (OFFSET 0), read by its lock and by its four facts
  CROSS JOIN LATERAL (SELECT CASE WHEN k.step IS NOT NULL THEN 'community_locked'
                                  ELSE category_rule_lock(q, me.id) END AS why OFFSET 0) l
  LEFT JOIN quest_item qi ON qi.id = q.item_id AND qi.status = 'active'
  LEFT JOIN quest_item ci ON ci.id = c.item_id AND ci.status = 'active'
  LEFT JOIN quest_first_bonus fb ON fb.quest_id = q.id
  LEFT JOIN quest_bonus_slot fs ON fs.quest_id = q.id AND fs.enrollment_id = me.id
  ORDER BY c.position, c.id, q.position, q.id;
END $$;
REVOKE ALL ON FUNCTION member_event_quests(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION member_event_quests(uuid) TO questify_app;

-- ================================================================ a game's answer
-- Last body: 0257. New: a quest that is done to its cap is over, however it was done.
CREATE OR REPLACE FUNCTION game_answer(played game_round, replay boolean)
  RETURNS TABLE (verdict text, completion_id bigint, points bigint, score bigint, balance bigint,
                 attempts_left integer, replayed boolean, result jsonb, reason text, closed boolean)
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  SELECT CASE WHEN played.status = 'passed' AND played.completion_id IS NULL THEN 'done' ELSE played.status END,
         played.completion_id, l.score_delta, n.score, n.balance,
         game_left(n.id, q), replay, played.result, played.reason,
         a.passed OR game_spent(n.id, q) OR period_count(n.id, q) >= q.repeat_cap
  FROM enrollment n
  JOIN quest q ON q.id = played.quest_id
  CROSS JOIN LATERAL game_attempts(n.id, q) a
  LEFT JOIN ledger_entry l ON l.completion_id = played.completion_id AND l.kind = 'quest'
  WHERE n.id = played.enrollment_id;
END $$;
