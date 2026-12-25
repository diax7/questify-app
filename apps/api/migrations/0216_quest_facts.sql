-- A quest's four optional facts (ruling R29; FR-221, FR-222; plan docs/plans/2026-12-24-player-server.md section 9): where it is
-- in words, how many minutes it takes, how hard it is, and one tip. The organizer gives them; a quest without them is as it
-- was. A hidden quest is listed nowhere, and a locked one gives none of the four: the doors themselves leave them out.
SET LOCAL lock_timeout = '10s';

ALTER TABLE quest
  ADD COLUMN place_ar   text    CHECK (char_length(place_ar) BETWEEN 1 AND 60),
  ADD COLUMN place_en   text    CHECK (char_length(place_en) BETWEEN 1 AND 60),
  ADD COLUMN minutes    integer CHECK (minutes BETWEEN 1 AND 240),
  ADD COLUMN difficulty text    CHECK (difficulty IN ('easy', 'medium', 'hard')),
  ADD COLUMN tip_ar     text    CHECK (char_length(tip_ar) BETWEEN 1 AND 200),
  ADD COLUMN tip_en     text    CHECK (char_length(tip_en) BETWEEN 1 AND 200);
-- the table's own grants are by column (0010); row-level security stays the wall between tenants
GRANT SELECT (place_ar, place_en, minutes, difficulty, tip_ar, tip_en), INSERT (place_ar, place_en, minutes, difficulty, tip_ar, tip_en),
      UPDATE (place_ar, place_en, minutes, difficulty, tip_ar, tip_en) ON quest TO questify_app;

-- ================================================================ the members' list
-- As 0193, in PL/pgSQL (docs/rules.md) and with the facts of a quest that is not locked for this player.
DROP FUNCTION member_event_quests(uuid);
CREATE FUNCTION member_event_quests(target uuid)
  RETURNS TABLE (category_id uuid, category_name_ar text, category_name_en text, category_position integer, quest_id uuid,
                 title_ar text, title_en text, description_ar text, description_en text, type text, points integer,
                 repeat_cap integer, opens_at timestamptz, closes_at timestamptz, quest_position integer, done integer,
                 earned bigint, verification text[], order_mode text, category_opens_at timestamptz, unlock_after uuid,
                 unlock_after_name_ar text, unlock_after_name_en text, completion_bonus integer, bonus_earned bigint,
                 bonus_settled boolean, lock text, steps_done integer, steps_needed integer, refresh text,
                 resets_at timestamptz, item_ar text, item_en text, bonus_item_ar text, bonus_item_en text,
                 place_lat numeric, place_lng numeric, place_radius_m integer, daily_cap integer, met_today integer,
                 game_left integer, game_passed boolean, community_lock jsonb, category_community_lock jsonb,
                 flash_closes_at timestamptz, boost jsonb, first_bonus_points integer, first_bonus_slots integer,
                 first_bonus_place integer, paused boolean, submission_accepts jsonb, place_ar text, place_en text,
                 minutes integer, difficulty text, tip_ar text, tip_en text)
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
         CASE WHEN l.why IS NULL THEN q.tip_en END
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

-- ================================================================ the public list
-- As 0211, with the place and the minutes of a quest somebody who joins now could play.
DROP FUNCTION public_event_quests(text);
CREATE FUNCTION public_event_quests(code text)
  RETURNS TABLE (category_id uuid, category_name_ar text, category_name_en text, category_position integer, quest_id uuid,
                 title_ar text, title_en text, description_ar text, description_en text, type text, points integer,
                 opens_at timestamptz, closes_at timestamptz, quest_position integer, place_ar text, place_en text,
                 minutes integer)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev event := public_event_of(code);
BEGIN
  IF ev.id IS NULL THEN
    RETURN;
  END IF;
  RETURN QUERY
  SELECT c.id, c.name_ar, c.name_en, c.position, q.id, q.title_ar, q.title_en, q.description_ar, q.description_en,
         q.type, q.points, q.opens_at, q.closes_at, q.position,
         CASE WHEN f.free THEN q.place_ar END, CASE WHEN f.free THEN q.place_en END, CASE WHEN f.free THEN q.minutes END
  FROM public_quests_of(ev) AS q JOIN category c ON c.id = q.category_id AND c.event_id = ev.id
  -- locked for somebody who joins now; asked only of a quest that has something to say
  CROSS JOIN LATERAL (SELECT CASE WHEN num_nonnulls(q.place_ar, q.place_en, q.minutes) = 0 THEN false
                                  ELSE category_rule_lock(q, NULL::uuid) IS NULL END AS free OFFSET 0) f
  ORDER BY c.position, c.id, q.position, q.id;
END $$;
REVOKE ALL ON FUNCTION public_event_quests(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_event_quests(text) TO questify_app;

-- ================================================================ copies and templates
-- As 0121, with the facts.
CREATE OR REPLACE FUNCTION event_copy_quests(src event, tgt event, shift interval) RETURNS integer
  LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  n integer;
BEGIN
  INSERT INTO quest (id, organizer_id, event_id, category_id, type, title_ar, title_en, description_ar, description_en,
                     points, repeat_cap, opens_at, closes_at, visible, position, type_config, verification, item_id,
                     place_lat, place_lng, place_radius_m, flash, place_ar, place_en, minutes, difficulty, tip_ar, tip_en)
  SELECT copy_id(q.id, tgt.id), tgt.organizer_id, tgt.id, copy_id(q.category_id, tgt.id), q.type, q.title_ar, q.title_en,
         q.description_ar, q.description_en, q.points, q.repeat_cap, q.opens_at + shift, q.closes_at + shift, q.visible,
         q.position,
         CASE WHEN q.type = 'enter_code' THEN jsonb_set(q.type_config, '{code}', to_jsonb(fresh_entry_code()))
              ELSE q.type_config END,
         q.verification, copy_id(q.item_id, tgt.id), q.place_lat, q.place_lng, q.place_radius_m, q.flash,
         q.place_ar, q.place_en, q.minutes, q.difficulty, q.tip_ar, q.tip_en
  FROM quest q WHERE q.event_id = src.id AND q.deleted_at IS NULL AND NOT content_held('quest', q.id);
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO quest_first_bonus (quest_id, organizer_id, event_id, points, slots)
  SELECT copy_id(b.quest_id, tgt.id), tgt.organizer_id, tgt.id, b.points, b.slots
  FROM quest_first_bonus b WHERE b.event_id = src.id AND NOT EXISTS (SELECT 1 FROM quest d WHERE d.id = b.quest_id AND (d.deleted_at IS NOT NULL OR content_held('quest', d.id)));
  INSERT INTO passport_step (id, organizer_id, event_id, quest_id, name_ar, name_en, position)
  SELECT copy_id(p.id, tgt.id), tgt.organizer_id, tgt.id, copy_id(p.quest_id, tgt.id), p.name_ar, p.name_en, p.position
  FROM passport_step p WHERE p.event_id = src.id AND NOT EXISTS (SELECT 1 FROM quest d WHERE d.id = p.quest_id AND (d.deleted_at IS NOT NULL OR content_held('quest', d.id)));
  UPDATE event e SET focus_quest_id = copy_id(src.focus_quest_id, tgt.id)
  WHERE e.id = tgt.id AND src.focus_quest_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM quest d WHERE d.id = src.focus_quest_id AND (d.deleted_at IS NOT NULL OR content_held('quest', d.id)));
  RETURN n;
END $$;

-- As 0115, with the facts a template's quest may have.
CREATE OR REPLACE FUNCTION template_add_category(tgt event, cat jsonb, cat_position integer) RETURNS integer
  LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  cat_id uuid := gen_random_uuid();
  item   jsonb;
  placed integer := 0;
BEGIN
  INSERT INTO category (id, organizer_id, event_id, name_ar, name_en, position, order_mode, completion_bonus)
  VALUES (cat_id, tgt.organizer_id, tgt.id, cat ->> 'nameAr', cat ->> 'nameEn', cat_position,
          cat ->> 'orderMode', (cat ->> 'completionBonus')::integer);
  FOR item IN SELECT q FROM jsonb_array_elements(cat -> 'quests') AS q LOOP
    INSERT INTO quest (organizer_id, event_id, category_id, type, title_ar, title_en, description_ar, description_en,
                       points, repeat_cap, position, type_config, place_ar, place_en, minutes, difficulty, tip_ar, tip_en)
    VALUES (tgt.organizer_id, tgt.id, cat_id, item ->> 'type', item ->> 'titleAr', item ->> 'titleEn',
            item ->> 'descriptionAr', item ->> 'descriptionEn', (item ->> 'points')::integer,
            (item ->> 'repeatCap')::integer, placed, item -> 'typeConfig', item ->> 'placeNameAr', item ->> 'placeNameEn',
            (item ->> 'minutes')::integer, item ->> 'difficulty', item ->> 'tipAr', item ->> 'tipEn');
    placed := placed + 1;
  END LOOP;
  RETURN placed;
END $$;

-- ================================================================ a reported quest
-- A player reports what they read, so the place and the tip follow the description. It gives way to them, and the whole stays
-- inside a report's 4,096 bytes (0121) even in four-byte characters.
CREATE FUNCTION report_quest_text(description text, place text, tip text) RETURNS text
  LANGUAGE plpgsql IMMUTABLE SET search_path = public, pg_temp AS $$
DECLARE
  facts text := concat_ws(E'\n', place, tip);
BEGIN
  RETURN nullif(concat_ws(E'\n', left(description, least(300, 379 - char_length(facts))), nullif(facts, '')), '');
END $$;
REVOKE ALL ON FUNCTION report_quest_text(text, text, text) FROM PUBLIC;

-- As 0195, in PL/pgSQL (docs/rules.md).
CREATE OR REPLACE FUNCTION report_snapshot(target_kind text, target uuid) RETURNS jsonb
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
#variable_conflict use_column
DECLARE
  found_snapshot jsonb;
BEGIN
  SELECT CASE target_kind
    WHEN 'quest' THEN (SELECT jsonb_build_object('title', report_pair(q.title_ar, q.title_en, 120),
                                                 'text', report_pair(
                                                   report_quest_text(q.description_ar, q.place_ar, q.tip_ar),
                                                   report_quest_text(q.description_en, q.place_en, q.tip_en), 380))
                       FROM quest q WHERE q.id = target)
    WHEN 'reward' THEN (SELECT jsonb_build_object('title', report_pair(r.name_ar, r.name_en, 120),
                                                  'text', report_pair(r.description_ar, r.description_en, 300))
                        FROM reward r WHERE r.id = target)
    WHEN 'announcement' THEN (SELECT jsonb_build_object('title', report_pair(a.title_ar, a.title_en, 120),
                                                        'text', report_pair(a.body_ar, a.body_en, 300))
                              FROM announcement a WHERE a.id = target)
    WHEN 'category' THEN (SELECT jsonb_build_object('title', report_pair(c.name_ar, c.name_en, 120))
                          FROM category c WHERE c.id = target)
    WHEN 'session' THEN (SELECT jsonb_build_object('title', report_pair(s.title_ar, s.title_en, 120),
                                                   'text', report_pair(s.description_ar, s.description_en, 300))
                         FROM event_session s WHERE s.id = target)
    WHEN 'sponsor' THEN (SELECT jsonb_build_object('title', report_pair(s.name_ar, s.name_en, 120))
                         FROM sponsor s WHERE s.id = target)
    WHEN 'event' THEN (SELECT jsonb_build_object('title', report_pair(e.name_ar, e.name_en, 120),
                                                 'text', report_pair(e.rules_ar, e.rules_en, 300))
                       FROM event e WHERE e.id = target)
    WHEN 'username' THEN (SELECT jsonb_build_object('username', p.username)
                          FROM player p WHERE p.id = target AND p.username IS NOT NULL)
    WHEN 'media' THEN (SELECT jsonb_build_object('title', report_pair(q.title_ar, q.title_en, 120))
                       FROM submission s JOIN quest q ON q.id = s.quest_id WHERE s.photo = target)
  END INTO found_snapshot;
  RETURN found_snapshot;
END $$;
