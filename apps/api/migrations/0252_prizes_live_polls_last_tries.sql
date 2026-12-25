-- Four small answers the app's pages asked for (order server-last, points N, O, Q and R): the prize behind an offer on
-- My QR and behind a line of the points record, which poll the organizer opens live, and what a stage paid for a game's
-- last try. No table, column, index, trigger, policy or table grant changes.
SET LOCAL lock_timeout = '10s';

-- ================================================================ my offers at the desk
-- As 0167 with the prize, so My QR shows the prize's own picture. In PL/pgSQL now, as the next one (docs/rules.md).
DROP FUNCTION my_desk_sales();
CREATE FUNCTION my_desk_sales()
  RETURNS TABLE (sale_id uuid, event_id uuid, event_name_ar text, event_name_en text, kind text, name_ar text,
                 name_en text, price integer, offer_until timestamptz, balance_after bigint, desk_location_ar text,
                 desk_location_en text, first_redemption boolean, rules_ar text, rules_en text, just_bought boolean,
                 currency jsonb, reward_id uuid)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  SELECT s.id, e.id, e.name_ar, e.name_en, r.kind, r.name_ar, r.name_en, s.price, s.offer_until, n.balance - s.price,
         e.desk_location_ar, e.desk_location_en, NOT EXISTS (SELECT 1 FROM redemption d WHERE d.enrollment_id = n.id),
         e.shop_rules_ar, e.shop_rules_en, desk_just_bought(n.id, s.reward_id), e.config -> 'terms' -> 'currency',
         s.reward_id
  FROM enrollment n
  JOIN desk_sale s ON s.enrollment_id = n.id AND s.status = 'offered' AND s.offer_until > now()
  JOIN reward r ON r.id = s.reward_id
  JOIN event e ON e.id = n.event_id
  WHERE n.player_id = app_player_id() AND n.status = 'active'
  ORDER BY s.created_at, s.id;
END $$;
REVOKE ALL ON FUNCTION my_desk_sales() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION my_desk_sales() TO questify_app;

-- ================================================================ the points record
-- As before with the reward a line is about: a hold, its return and a purchase name one, every other line none.
DROP FUNCTION member_activity(uuid, bigint, integer);
CREATE FUNCTION member_activity(target uuid, before_id bigint, page integer)
  RETURNS TABLE (id bigint, at timestamptz, kind text, score_delta bigint, balance_delta bigint, quest_id uuid,
                 title_ar text, title_en text, multiplier integer, bonus_slots integer, streak_days integer,
                 reward_id uuid)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  WITH me AS (
    SELECT n.id FROM enrollment n JOIN player p ON p.id = n.player_id
    WHERE n.event_id = target AND n.player_id = app_player_id() AND n.status = 'active' AND p.status = 'active'
  )
  SELECT l.id, l.created_at, l.kind, l.score_delta, l.balance_delta, l.quest_id,
         coalesce(q.title_ar, r.name_ar, k.name_ar, i.name_ar, g.name_ar, cg.title_ar, es.title_ar, es.title_en),
         coalesce(q.title_en, r.name_en, k.name_en, i.name_en, g.name_en, cg.title_en, es.title_en, es.title_ar),
         bo.multiplier,
         CASE WHEN l.kind = 'first_bonus' THEN fb.slots END,
         sd.days,
         r.id
  FROM me
  JOIN ledger_entry l ON l.enrollment_id = me.id
  LEFT JOIN quest q ON q.id = l.quest_id
  LEFT JOIN redemption d ON d.id = l.redemption_id
  LEFT JOIN reward r ON r.id = d.reward_id
  LEFT JOIN rank_prize k ON k.id = d.rank_prize_id
  LEFT JOIN quest_item i ON i.id = d.quest_item_id
  LEFT JOIN category g ON g.id = l.category_id
  LEFT JOIN community_step cs ON cs.id = l.community_step_id
  LEFT JOIN community_goal cg ON cg.id = cs.goal_id
  LEFT JOIN event_session es ON es.id = l.session_id
  LEFT JOIN boost bo ON bo.id = l.boost_id
  LEFT JOIN quest_first_bonus fb ON fb.quest_id = l.quest_id AND l.kind = 'first_bonus'
  LEFT JOIN event_streak_day sd ON sd.entry_id = l.id AND l.kind = 'streak'
  WHERE before_id IS NULL OR l.id < before_id
  ORDER BY l.id DESC
  LIMIT least(greatest(coalesce(page, 25), 1), 100);
END $$;
REVOKE ALL ON FUNCTION member_activity(uuid, bigint, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION member_activity(uuid, bigint, integer) TO questify_app;

-- ================================================================ the members' list
-- As 0216 with `live_poll`: a vote its organizer opens on the big screen (T-306). It is the same for every player.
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
                 minutes integer, difficulty text, tip_ar text, tip_en text, live_poll boolean)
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
            AND rv.kind IS DISTINCT FROM 'streak'),
         q.verification,
         c.order_mode, c.opens_at, c.unlock_after,
         CASE WHEN sees_category(me.id, u) THEN u.name_ar END,
         CASE WHEN sees_category(me.id, u) THEN u.name_en END,
         c.completion_bonus,
         (SELECT coalesce(sum(l.score_delta), 0)::bigint FROM ledger_entry l
          WHERE l.enrollment_id = me.id AND l.category_id = c.id),
         EXISTS (SELECT 1 FROM category_bonus b
                 WHERE b.enrollment_id = me.id AND b.category_id = c.id
                   AND b.period_start >= category_period_start(c, e)),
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
         q.type = 'vote' AND q.type_config ? 'live'
  FROM me
  JOIN event e ON e.id = target
  JOIN category c ON c.event_id = target AND sees_category(me.id, c)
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

-- ================================================================ what a game's last try brought
-- As own_bonus, for a round of the caller's own that was not passed and was the last try: it closes its quest without a
-- completion, and when that finished the stage, the stage's bonus was written in the same moment (game_last_attempt).
CREATE FUNCTION own_round_bonus(played bigint)
  RETURNS TABLE (category_id uuid, points bigint, name_ar text, name_en text, item_ar text, item_en text,
                 item_outcome text, item_until timestamptz, item_time_zone text)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  SELECT b.category_id, coalesce(l.score_delta, 0), c.name_ar, c.name_en, i.name_ar, i.name_en,
         CASE WHEN d.id IS NOT NULL THEN 'pending' ELSE m.reason END, d.reserved_until, e.timezone
  FROM game_round r
  JOIN enrollment n ON n.id = r.enrollment_id AND n.player_id = app_player_id()
  JOIN category_bonus b ON b.enrollment_id = n.id AND b.completion_id IS NULL AND b.created_at = r.finished_at
  JOIN category c ON c.id = b.category_id
  JOIN event e ON e.id = b.event_id
  LEFT JOIN ledger_entry l ON l.id = b.entry_id
  LEFT JOIN redemption d ON d.enrollment_id = b.enrollment_id AND d.source_category_id = b.category_id
    AND d.source_period = b.period_start AND d.quest_item_id IS NOT NULL
  LEFT JOIN quest_item_miss m ON m.enrollment_id = b.enrollment_id AND m.source_category_id = b.category_id
    AND m.source_period = b.period_start
  LEFT JOIN quest_item i ON i.id = coalesce(d.quest_item_id, m.quest_item_id)
  WHERE r.id = played;
END $$;
REVOKE ALL ON FUNCTION own_round_bonus(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION own_round_bonus(bigint) TO questify_app;
