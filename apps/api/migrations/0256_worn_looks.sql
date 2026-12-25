-- The character a player wears is seen wherever a player is seen (order server-after-review, point 3). `player.avatar`
-- is one of the six free pictures; what somebody has earned and wears stands in `player_equipment`. The rankings and a
-- player's page in the app have always sent both. Every other read sent the free picture alone, so the big screen, the
-- winners, the kiosk, the prize desk, the stations, the organizer's lists and Questify's console showed somebody else.
--
-- `worn_avatar` and `worn_frame` say what a player looks like, once for all of them: `avatar` in these answers is now
-- the worn character's key, or the free picture when none is worn. In every answer the web reads `frame` stands beside
-- it, null when none is worn; what only the app reads (the operators' screens, two players who met) has the picture
-- alone. The rankings, the player's own account and the list of whom somebody blocked stay as they are.
--
-- Whoever is hidden stays hidden: event_results leaves out the frame of a blocked player as it leaves out the picture,
-- and an erased account has no equipment. The API of the release before goes on working: no column moves or goes, each
-- new one stands last. Seven LANGUAGE sql functions become plpgsql on the way (ADR-670). No table, index, trigger,
-- policy or table grant changes.
SET LOCAL lock_timeout = '10s';

-- What a player looks like. No grant: the reads below call them, each behind its own check of who asks. Written for a
-- select list: a list with a page asks only for the rows of its page.
CREATE FUNCTION worn_avatar(subject uuid, starter text) RETURNS text
LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
DECLARE
  worn text;
BEGIN
  SELECT i.visual_key INTO worn FROM player_equipment e JOIN item i ON i.id = e.character_id
  WHERE e.player_id = subject;
  RETURN coalesce(worn, starter);
END $$;
REVOKE ALL ON FUNCTION worn_avatar(uuid, text) FROM PUBLIC;

CREATE FUNCTION worn_frame(subject uuid) RETURNS text
LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
DECLARE
  worn text;
BEGIN
  SELECT i.visual_key INTO worn FROM player_equipment e JOIN item i ON i.id = e.frame_id
  WHERE e.player_id = subject;
  RETURN worn;
END $$;
REVOKE ALL ON FUNCTION worn_frame(uuid) FROM PUBLIC;

-- ============================================================ the hall: big screen, winners, kiosk

-- Last body: 0221. New: the worn character and its frame.
CREATE OR REPLACE FUNCTION screen_ranking() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev          event := screen_event();
  shut        text := screen_shut(ev);
  looks       jsonb := ev.config #> '{layout,looks,ranking}';
  show_scores boolean;
  finished    integer;
BEGIN
  IF shut IS NULL AND NOT ranking_on(ev) THEN
    shut := 'ranking_off';
  END IF;
  IF shut IS NOT NULL THEN
    RETURN jsonb_build_object('shut', shut);
  END IF;
  show_scores := looks IS NULL
    OR (jsonb_typeof(looks) = 'object' AND ((looks -> 'scores') IS NULL OR looks -> 'scores' = '"shown"'::jsonb));
  SELECT count(*)::integer INTO finished
  FROM (SELECT 1 FROM quest_completion c
        WHERE c.event_id = ev.id AND c.created_at > now() - interval '10 minutes' LIMIT 10000) r;
  RETURN jsonb_build_object('shut', NULL, 'recent', finished, 'rows', coalesce((
    SELECT jsonb_agg(
      jsonb_build_object('place', u.place, 'username', p.username, 'avatar', worn_avatar(p.id, p.avatar),
                         'frame', worn_frame(p.id))
        || CASE WHEN show_scores THEN jsonb_build_object('score', e.score) ELSE '{}'::jsonb END
        || full_name_part(e.id)
      ORDER BY u.place)
    FROM unnest(rank_top_ten_ids(ev.id)) WITH ORDINALITY AS u(enrollment_id, place)
    JOIN enrollment e ON e.id = u.enrollment_id
    JOIN player p ON p.id = e.player_id), '[]'::jsonb)) || names_part(ev);
END $$;

-- Last body: 0109. New: the worn character and its frame.
CREATE OR REPLACE FUNCTION screen_finale() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev   event := screen_event();
  shut text := CASE WHEN event_status_now(ev.status, ev.starts_at, ev.ends_at) = 'archived' THEN 'event_ended'
                    WHEN NOT big_screen_on(ev) THEN 'feature_off' END;
  f    finale%ROWTYPE;
  g    community_goal%ROWTYPE;
BEGIN
  IF shut IS NOT NULL THEN
    RETURN jsonb_build_object('shut', shut);
  END IF;
  SELECT * INTO f FROM finale x WHERE x.event_id = ev.id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('shut', NULL, 'finale', NULL);
  END IF;
  IF finale_revealed(ev) THEN
    RETURN jsonb_build_object('shut', NULL, 'finale', jsonb_build_object(
      'startsAt', f.starts_at, 'phase', 'reveal', 'winners', coalesce((
        SELECT jsonb_agg(jsonb_build_object('place', x.rank, 'username', p.username,
                                            'avatar', worn_avatar(p.id, p.avatar), 'frame', worn_frame(p.id))
                         || full_name_part(n.id) ORDER BY x.rank)
        FROM result_place x
        JOIN enrollment n ON n.id = x.enrollment_id
        JOIN player p ON p.id = n.player_id
        WHERE x.event_id = ev.id AND x.rank <= 10), '[]'::jsonb)) || names_part(ev));
  END IF;
  IF now() < f.starts_at THEN
    RETURN jsonb_build_object('shut', NULL, 'finale', jsonb_build_object('startsAt', f.starts_at, 'phase', 'countdown'));
  END IF;
  SELECT * INTO g FROM community_goal x
  WHERE x.id = f.goal_id AND community_on(ev) AND feature_enabled(ev, 'community');
  IF NOT FOUND THEN
    RETURN jsonb_build_object('shut', NULL, 'finale', jsonb_build_object('startsAt', f.starts_at, 'phase', 'waiting'));
  END IF;
  RETURN jsonb_build_object('shut', NULL, 'finale', jsonb_build_object(
    'startsAt', f.starts_at, 'phase', 'push', 'goal', jsonb_build_object(
      'title', jsonb_build_object('ar', g.title_ar, 'en', g.title_en), 'measure', g.measure, 'target', g.target,
      'progress', g.progress, 'status', g.status, 'endsAt', community_close_at(g.ends_at, ev.ends_at),
      'steps', coalesce((SELECT jsonb_agg(jsonb_build_object('threshold', s.threshold, 'isGoal', s.is_goal,
                                                             'reached', r.reached_at IS NOT NULL) ORDER BY s.threshold)
                         FROM community_step s LEFT JOIN community_reach r ON r.step_id = s.id
                         WHERE s.goal_id = g.id), '[]'::jsonb))));
END $$;

-- Last body: 0058. New: the worn character, and its frame as the last column.
DROP FUNCTION kiosk_scan_subject(uuid);
CREATE FUNCTION kiosk_scan_subject(scanned uuid) RETURNS TABLE (username text, avatar text, frame text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  d paired_device := current_device();
BEGIN
  IF d.kind <> 'kiosk' THEN
    RETURN;
  END IF;
  RETURN QUERY SELECT p.username, worn_avatar(p.id, p.avatar), worn_frame(p.id)
    FROM enrollment e JOIN player p ON p.id = e.player_id
    WHERE e.event_id = d.event_id AND e.player_id = scanned;
END $$;
REVOKE ALL ON FUNCTION kiosk_scan_subject(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kiosk_scan_subject(uuid) TO questify_app;

-- ============================================================ results

-- Last body: 0034. New: the worn character, and its frame as the last column.
DROP FUNCTION results_places(uuid);
CREATE FUNCTION results_places(target_event uuid)
RETURNS TABLE (rank integer, enrollment_id uuid, username text, avatar text, score bigint, open_flags integer,
               flag_kinds text[], prize_id uuid, prize_kind text, prize_name_ar text, prize_name_en text,
               redemption_status text, frame text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev event := award_event_of(target_event);
BEGIN
  IF EXISTS (SELECT 1 FROM event_result x WHERE x.event_id = ev.id) THEN
    RETURN QUERY
    SELECT x.rank, x.enrollment_id, p.username, worn_avatar(p.id, p.avatar), x.score, x.open_flags,
           ARRAY(SELECT DISTINCT f.kind FROM flag f WHERE f.enrollment_id = x.enrollment_id AND f.status = 'open'
                 ORDER BY f.kind),
           k.id, k.kind, k.name_ar, k.name_en, d.status, worn_frame(p.id)
    FROM result_place x
    JOIN enrollment n ON n.id = x.enrollment_id
    JOIN player p ON p.id = n.player_id
    LEFT JOIN rank_prize k ON k.id = x.rank_prize_id
    LEFT JOIN redemption d ON d.id = x.redemption_id
    WHERE x.event_id = ev.id
    ORDER BY x.rank;
    RETURN;
  END IF;
  RETURN QUERY
  SELECT c.rank, c.enrollment_id, p.username, worn_avatar(p.id, p.avatar), c.score,
         (SELECT count(*)::integer FROM flag f WHERE f.enrollment_id = c.enrollment_id AND f.status = 'open'),
         ARRAY(SELECT DISTINCT f.kind FROM flag f WHERE f.enrollment_id = c.enrollment_id AND f.status = 'open'
               ORDER BY f.kind),
         k.id, k.kind, k.name_ar, k.name_en, NULL::text, worn_frame(p.id)
  FROM current_places(ev) c
  JOIN enrollment n ON n.id = c.enrollment_id
  JOIN player p ON p.id = n.player_id
  LEFT JOIN rank_prize k ON k.id = prize_for_rank(ev, c.rank)
  ORDER BY c.rank;
END $$;
REVOKE ALL ON FUNCTION results_places(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION results_places(uuid) TO questify_app;

-- Last body: 0120 (LANGUAGE sql). New: the worn character, and its frame as the last column; both hidden together.
DROP FUNCTION event_results(uuid);
CREATE FUNCTION event_results(target uuid)
RETURNS TABLE (rank integer, username text, avatar text, score bigint, prize_kind text, prize_name_ar text,
               prize_name_en text, mine boolean, redemption_id uuid, redemption_status text, claim_until timestamptz,
               full_name text, names text, hidden boolean, frame text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  WITH me AS (
    SELECT n.id FROM enrollment n JOIN player p ON p.id = n.player_id
    WHERE n.event_id = target AND n.player_id = app_player_id() AND n.status = 'active' AND p.status = 'active'
  )
  SELECT x.rank, CASE WHEN NOT hide.v THEN p.username END,
         CASE WHEN NOT hide.v THEN worn_avatar(p.id, p.avatar) END, x.score, k.kind,
         k.name_ar, k.name_en, x.enrollment_id = me.id,
         CASE WHEN x.enrollment_id = me.id THEN d.id END, CASE WHEN x.enrollment_id = me.id THEN d.status END,
         res.claim_until, CASE WHEN NOT hide.v THEN public_full_name(n.id) END, event_player_names(ev), hide.v,
         CASE WHEN NOT hide.v THEN worn_frame(p.id) END
  FROM me
  JOIN event ev ON ev.id = target
  JOIN event_result res ON res.event_id = target AND res.revealed_at IS NOT NULL
  JOIN result_place x ON x.event_id = res.event_id
  JOIN enrollment n ON n.id = x.enrollment_id
  JOIN player p ON p.id = n.player_id
  LEFT JOIN rank_prize k ON k.id = x.rank_prize_id
  LEFT JOIN redemption d ON d.id = x.redemption_id
  CROSS JOIN LATERAL (SELECT blocked_by_me(p.id) AS v) hide
  ORDER BY x.rank;
END $$;
REVOKE ALL ON FUNCTION event_results(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION event_results(uuid) TO questify_app;

-- ============================================================ the organizer's pages

-- Last body: 0250. New: the worn character, and its frame as the last column.
DROP FUNCTION event_players(uuid, uuid, integer, text, text, uuid);
CREATE FUNCTION event_players(target uuid, after_id uuid, page integer, prefix text, standing text DEFAULT NULL,
                              one uuid DEFAULT NULL)
RETURNS TABLE (enrollment_id uuid, username text, avatar text, status text, score bigint, joined_at timestamptz,
               open_flag bigint, redeem_paused boolean, rehearsal boolean, frame text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  size  integer := least(greatest(page, 1), 100);
  exact uuid;
BEGIN
  IF prefix IS NOT NULL AND one IS NULL THEN
    SELECT n.id INTO exact FROM player p JOIN enrollment n ON n.player_id = p.id AND n.event_id = target
    WHERE username_fold(p.username) = username_fold(prefix);
    IF exact IS NOT NULL AND after_id IS NULL THEN
      RETURN QUERY SELECT * FROM event_players(target, NULL, 1, NULL, standing, exact);
      size := CASE WHEN FOUND THEN size - 1 ELSE size END;
    END IF;
  END IF;
  RETURN QUERY
  SELECT n.id, p.username, worn_avatar(p.id, p.avatar), n.status, n.score, n.joined_at,
         (SELECT min(f.id) FROM flag f WHERE f.enrollment_id = n.id AND f.status = 'open'),
         n.redeem_paused_at IS NOT NULL,
         n.joined_via IS NOT DISTINCT FROM 'rehearsal', worn_frame(p.id)
  FROM event ev
  JOIN enrollment n ON n.event_id = ev.id
  JOIN player p ON p.id = n.player_id
  WHERE ev.id = target
    AND ev.organizer_id = app_organizer_id() AND in_event_scope(ev.id, app_event_scope())
    AND (standing IS NULL OR n.status = standing
         OR (standing = 'flagged'
             AND n.id IN (SELECT f.enrollment_id FROM flag f WHERE f.event_id = target AND f.status = 'open')))
    AND (one IS NULL OR n.id = one)
    AND (prefix IS NULL OR username_fold(p.username) LIKE
         replace(replace(replace(username_fold(left(prefix, 30)), '\', '\\'), '%', '\%'), '_', '\_') || '%')
    AND n.id IS DISTINCT FROM exact
    AND (after_id IS NULL OR after_id = exact
         OR NOT EXISTS (SELECT 1 FROM enrollment c WHERE c.id = after_id AND c.event_id = target)
         OR (n.joined_at, n.id) < (SELECT c.joined_at, c.id FROM enrollment c
                                   WHERE c.id = after_id AND c.event_id = target))
  ORDER BY n.joined_at DESC, n.id DESC
  LIMIT size;
END $$;
REVOKE ALL ON FUNCTION event_players(uuid, uuid, integer, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION event_players(uuid, uuid, integer, text, text, uuid) TO questify_app;

-- Last body: 0036 (LANGUAGE sql). New: the worn character, and its frame as the last column.
DROP FUNCTION join_requests(uuid, uuid, integer);
CREATE FUNCTION join_requests(target uuid, after_id uuid, page integer)
RETURNS TABLE (enrollment_id uuid, username text, avatar text, status text, waitlisted boolean,
               requested_at timestamptz, frame text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  SELECT n.id, p.username, worn_avatar(p.id, p.avatar), n.status, n.waitlisted, n.joined_at,
         worn_frame(p.id)
  FROM event ev
  JOIN enrollment n ON n.event_id = ev.id
  JOIN player p ON p.id = n.player_id
  WHERE ev.id = target
    AND ev.organizer_id = app_organizer_id() AND in_event_scope(ev.id, app_event_scope())
    AND n.status IN ('pending', 'declined') AND n.joined_via IS DISTINCT FROM 'rehearsal'
    AND (after_id IS NULL
         OR NOT EXISTS (SELECT 1 FROM enrollment c WHERE c.id = after_id AND c.event_id = target)
         OR (n.status = 'declined', n.joined_at, n.id)
            > (SELECT c.status = 'declined', c.joined_at, c.id FROM enrollment c
               WHERE c.id = after_id AND c.event_id = target))
  ORDER BY n.status = 'declined', n.joined_at, n.id
  LIMIT least(greatest(page, 1), 100);
END $$;
REVOKE ALL ON FUNCTION join_requests(uuid, uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION join_requests(uuid, uuid, integer) TO questify_app;

-- Last body: 0026 (LANGUAGE sql). New: the worn character, and its frame as the last column.
DROP FUNCTION event_operators(uuid);
CREATE FUNCTION event_operators(target_event uuid)
RETURNS TABLE (id uuid, player_id uuid, username text, avatar text, abilities text[], can_play boolean,
               quest_ids uuid[], invite_id uuid, created_at timestamptz, frame text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  SELECT sa.id, sa.player_id, p.username, worn_avatar(p.id, p.avatar), sa.abilities, sa.can_play,
         coalesce((SELECT array_agg(q.quest_id ORDER BY q.quest_id) FROM staff_assignment_quest q
                   WHERE q.assignment_id = sa.id), '{}'),
         sa.invite_id, sa.created_at, worn_frame(p.id)
  FROM staff_assignment sa JOIN player p ON p.id = sa.player_id
  WHERE sa.event_id = (operator_event_of(target_event)).id
  ORDER BY sa.created_at, sa.id;
END $$;
REVOKE ALL ON FUNCTION event_operators(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION event_operators(uuid) TO questify_app;

-- Last body: 0096. New: the worn character, and its frame as the last column.
DROP FUNCTION control_feed(uuid, integer);
CREATE FUNCTION control_feed(target_event uuid, page integer)
RETURNS TABLE (id bigint, at timestamptz, quest_id uuid, title_ar text, title_en text, method text, username text,
               avatar text, frame text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev event := award_event_of(target_event);
BEGIN
  RETURN QUERY
  SELECT c.id, c.created_at, c.quest_id, q.title_ar, q.title_en, c.method, p.username,
         worn_avatar(p.id, p.avatar), worn_frame(p.id)
  FROM quest_completion c
  JOIN quest q ON q.id = c.quest_id
  JOIN enrollment n ON n.id = c.enrollment_id
  JOIN player p ON p.id = n.player_id
  WHERE c.event_id = ev.id AND p.username IS NOT NULL
  ORDER BY c.created_at DESC, c.id DESC
  LIMIT least(greatest(coalesce(page, 30), 1), 100);
END $$;
REVOKE ALL ON FUNCTION control_feed(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION control_feed(uuid, integer) TO questify_app;

-- Last body: 0050. New: the worn character, and its frame as the last column.
DROP FUNCTION event_flags(uuid, boolean, bigint, integer);
CREATE FUNCTION event_flags(target_event uuid, open_only boolean, before_id bigint, page integer)
RETURNS TABLE (id bigint, kind text, status text, resolution text, raised_at timestamptz, last_seen_at timestamptz,
               resolved_at timestamptz, enrollment_id uuid, username text, avatar text, accounts integer,
               scans integer, waiting integer, hold boolean, frame text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev event := award_event_of(target_event);
BEGIN
  RETURN QUERY
  SELECT f.id, f.kind, f.status, f.resolution, f.raised_at, f.last_seen_at, f.resolved_at, f.enrollment_id,
         p.username, worn_avatar(p.id, p.avatar),
         CASE WHEN f.kind = 'shared_device' THEN
           (SELECT count(DISTINCT c.enrollment_id)::integer FROM quest_completion c
            WHERE c.event_id = ev.id AND c.device_id = f.device_id) END,
         CASE WHEN f.kind = 'minigame' THEN jsonb_array_length(f.evidence -> 'rounds')
              WHEN f.kind <> 'shared_device' THEN jsonb_array_length(f.evidence -> 'completions') END,
         (SELECT count(*)::integer FROM redemption d WHERE d.enrollment_id = f.enrollment_id AND d.status = 'reserved'),
         ev.flag_hold, worn_frame(p.id)
  FROM flag f
  JOIN enrollment n ON n.id = f.enrollment_id
  JOIN player p ON p.id = n.player_id
  WHERE f.event_id = ev.id AND (f.status = 'open') = coalesce(open_only, true)
    AND (before_id IS NULL OR f.id < before_id)
  ORDER BY f.id DESC
  LIMIT least(greatest(coalesce(page, 50), 1), 100);
END $$;
REVOKE ALL ON FUNCTION event_flags(uuid, boolean, bigint, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION event_flags(uuid, boolean, bigint, integer) TO questify_app;

-- Last body: 0198. New: the worn character, and its frame as the last column.
DROP FUNCTION flag_detail(uuid, bigint);
CREATE FUNCTION flag_detail(target_event uuid, target_flag bigint)
RETURNS TABLE (id bigint, kind text, status text, resolution text, note text, raised_at timestamptz,
               last_seen_at timestamptz, resolved_at timestamptz, resolved_by text, enrollment_id uuid, username text,
               avatar text, enrollment_status text, paused boolean, hold boolean, evidence jsonb, waiting jsonb,
               removals jsonb, frame text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev event := award_event_of(target_event);
BEGIN
  RETURN QUERY
  SELECT f.id, f.kind, f.status, f.resolution, f.note, f.raised_at, f.last_seen_at, f.resolved_at, staff_shown(su.id, ev.organizer_id),
         f.enrollment_id, p.username, worn_avatar(p.id, p.avatar), n.status,
         n.redeem_paused_at IS NOT NULL, ev.flag_hold,
         CASE WHEN f.kind = 'shared_device' THEN (
           SELECT coalesce(jsonb_agg(jsonb_build_object('enrollmentId', a.enrollment_id, 'username', ap.username,
                                                        'lastScanAt', a.last_at) ORDER BY a.last_at DESC), '[]')
           FROM (SELECT c.enrollment_id, max(c.created_at) AS last_at FROM quest_completion c
                 WHERE c.event_id = ev.id AND c.device_id = f.device_id GROUP BY c.enrollment_id) a
           JOIN enrollment an ON an.id = a.enrollment_id JOIN player ap ON ap.id = an.player_id)
         WHEN f.kind = 'device_integrity' THEN
           jsonb_build_array(jsonb_build_object('platform', f.evidence ->> 'platform',
                                                'reasons', coalesce(f.evidence -> 'reasons', '[]'),
                                                'checkedAt', f.evidence ->> 'checkedAt'))
         WHEN f.kind = 'minigame' THEN (
           SELECT coalesce(jsonb_agg(jsonb_build_object('at', x.entry ->> 'at', 'roundId', x.entry -> 'round',
                                                        'game', x.entry ->> 'game', 'level', x.entry ->> 'level',
                                                        'reason', x.entry ->> 'reason', 'verdict', r.status,
                                                        'result', r.result,
                                                        'questAr', q.title_ar, 'questEn', q.title_en)
                                     ORDER BY x.n), '[]')
           FROM jsonb_array_elements(f.evidence -> 'rounds') WITH ORDINALITY AS x(entry, n)
           LEFT JOIN game_round r ON r.id = (x.entry ->> 'round')::bigint AND r.enrollment_id = f.enrollment_id
           LEFT JOIN quest q ON q.id = r.quest_id)
         ELSE (
           SELECT coalesce(jsonb_agg(jsonb_build_object('at', c.created_at, 'method', c.method, 'questAr', q.title_ar,
                                                        'questEn', q.title_en, 'operator', op.username,
                                                        'distanceM', cp.venue_distance_m, 'accuracyM', cp.accuracy_m,
                                                        'mocked', cp.mocked,
                                                        'gapM', CASE WHEN q.place_lat IS NOT NULL AND pv.id IS NOT NULL THEN rounded_m(
                                                          place_gap_m(q.place_lat, q.place_lng, q.place_radius_m,
                                                                      pv.place_lat, pv.place_lng, pv.place_radius_m))
                                                          END,
                                                        'seconds', CASE WHEN q.place_lat IS NOT NULL AND pv.id IS NOT NULL THEN
                                                          round(extract(epoch FROM c.created_at - pv.created_at))::integer
                                                          END)
                                     ORDER BY c.id), '[]')
           FROM quest_completion c
           JOIN quest q ON q.id = c.quest_id
           LEFT JOIN ledger_entry l ON l.completion_id = c.id AND l.kind = 'quest'
           LEFT JOIN player op ON op.id = l.operator_id
           LEFT JOIN completion_position cp ON cp.completion_id = c.id
           LEFT JOIN LATERAL previous_placed(c) pv ON true
           WHERE c.enrollment_id = f.enrollment_id
             AND c.id IN (SELECT (x #>> '{}')::bigint FROM jsonb_array_elements(f.evidence -> 'completions') x))
         END,
         (SELECT coalesce(jsonb_agg(jsonb_build_object('nameAr', coalesce(r.name_ar, k.name_ar, i.name_ar),
                                                       'nameEn', coalesce(r.name_en, k.name_en, i.name_en),
                                                       'reservedUntil', d.reserved_until) ORDER BY d.created_at), '[]')
          FROM redemption d LEFT JOIN reward r ON r.id = d.reward_id LEFT JOIN rank_prize k ON k.id = d.rank_prize_id
          LEFT JOIN quest_item i ON i.id = d.quest_item_id
          WHERE d.enrollment_id = f.enrollment_id AND d.status = 'reserved'),
         (SELECT coalesce(jsonb_agg(jsonb_build_object('entryId', l.id, 'at', l.created_at, 'score', l.score_delta,
                                                       'balance', l.balance_delta, 'reason', ln.reason)
                                    ORDER BY l.id), '[]')
          FROM ledger_entry l LEFT JOIN ledger_note ln ON ln.entry_id = l.id
          WHERE l.enrollment_id = f.enrollment_id AND l.kind = 'removal' AND l.created_at >= f.raised_at),
         worn_frame(p.id)
  FROM flag f
  JOIN enrollment n ON n.id = f.enrollment_id
  JOIN player p ON p.id = n.player_id
  LEFT JOIN staff_user su ON su.id = f.resolved_by
  WHERE f.id = target_flag AND f.event_id = ev.id;
END $$;
REVOKE ALL ON FUNCTION flag_detail(uuid, bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION flag_detail(uuid, bigint) TO questify_app;

-- Last body: 0047. New: the worn character, and its frame as the last column.
DROP FUNCTION quest_item_misses(uuid, uuid);
CREATE FUNCTION quest_item_misses(target_event uuid, target_item uuid)
RETURNS TABLE (username text, avatar text, at timestamptz, source text, source_ar text, source_en text,
               reason text, frame text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev event := award_event_of(target_event);
BEGIN
  RETURN QUERY
  SELECT p.username, worn_avatar(p.id, p.avatar), m.created_at,
         CASE WHEN m.source_completion_id IS NOT NULL THEN 'quest' ELSE 'category' END,
         coalesce(q.title_ar, g.name_ar), coalesce(q.title_en, g.name_en), m.reason, worn_frame(p.id)
  FROM quest_item_miss m
  JOIN enrollment n ON n.id = m.enrollment_id
  JOIN player p ON p.id = n.player_id
  LEFT JOIN quest_completion c ON c.id = m.source_completion_id
  LEFT JOIN quest q ON q.id = c.quest_id
  LEFT JOIN category g ON g.id = m.source_category_id
  WHERE m.event_id = ev.id AND m.quest_item_id = target_item
  ORDER BY m.created_at DESC, m.id DESC
  LIMIT 200;
END $$;
REVOKE ALL ON FUNCTION quest_item_misses(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION quest_item_misses(uuid, uuid) TO questify_app;

-- Last body: 0193. New: the worn character, and its frame as the last column.
DROP FUNCTION event_tickets(uuid, text, text, bigint, integer);
CREATE FUNCTION event_tickets(target_event uuid, wanted text, wanted_kind text, cursor_id bigint, page integer)
RETURNS TABLE (id bigint, kind text, quest_id uuid, quest_title_ar text, quest_title_en text, enrollment_id uuid,
               username text, avatar text, body text, marked boolean, status text, queue text, outcome text,
               reply text, answered_by text, answerer text, answerer_deleted boolean, created_at timestamptz,
               closed_at timestamptz, reported_enrollment_id uuid, reported_username text,
               escalated_at timestamptz, escalation_note text, escalated_by text, returned_at timestamptz,
               return_note text, photo_key text, frame text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
DECLARE
  ev event := award_event_of(target_event);
BEGIN
  RETURN QUERY
  SELECT t.id, t.kind, t.quest_id, q.title_ar, q.title_en, t.enrollment_id, p.username,
         worn_avatar(p.id, p.avatar), t.body, t.marked,
         t.status, t.queue, t.outcome, t.reply,
         CASE WHEN t.answered_by_operator IS NOT NULL THEN 'operator'
              WHEN t.answered_by_staff IS NOT NULL THEN 'staff'
              WHEN t.answered_by_admin IS NOT NULL THEN 'admin' END,
         coalesce(op.username, staff_shown(su.id, ev.organizer_id)), coalesce(op.status = 'deleted', false), t.created_at, t.closed_at,
         t.reported_enrollment_id, rp.username, t.escalated_at, t.escalation_note, staff_shown(es.id, ev.organizer_id), t.returned_at,
         t.return_note, m.key, worn_frame(p.id)
  FROM ticket t
  JOIN player p ON p.id = t.player_id
  LEFT JOIN quest q ON q.id = t.quest_id
  LEFT JOIN player op ON op.id = t.answered_by_operator
  LEFT JOIN staff_user su ON su.id = t.answered_by_staff
  LEFT JOIN staff_user es ON es.id = t.escalated_by_staff
  LEFT JOIN enrollment rn ON rn.id = t.reported_enrollment_id
  LEFT JOIN player rp ON rp.id = rn.player_id
  LEFT JOIN media_object m ON m.id = t.photo AND m.event_id = t.event_id
  WHERE t.event_id = ev.id
    AND (wanted_kind IS NULL OR t.kind = wanted_kind)
    AND CASE wanted
          WHEN 'open' THEN t.status = 'open' AND t.queue = 'event' AND (cursor_id IS NULL OR t.id > cursor_id)
          WHEN 'with_questify' THEN t.status = 'open' AND t.queue = 'questify'
                                    AND (cursor_id IS NULL OR t.id > cursor_id)
          WHEN 'closed' THEN t.status = 'closed' AND (cursor_id IS NULL OR t.id < cursor_id)
          ELSE false
        END
  ORDER BY CASE WHEN wanted = 'closed' THEN -t.id ELSE t.id END
  LIMIT least(greatest(coalesce(page, 50), 1), 100);
END $$;
REVOKE ALL ON FUNCTION event_tickets(uuid, text, text, bigint, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION event_tickets(uuid, text, text, bigint, integer) TO questify_app;

-- Last body: 0247. New: the worn character, and its frame as the last column. No grant, as before. The two reads that
-- pass its rows on have the same columns, so all three are made again; their bodies are the ones of 0247.
DROP FUNCTION event_submissions(uuid, text, bigint, integer);
DROP FUNCTION operator_submissions(uuid, bigint, integer);
DROP FUNCTION queue_rows(uuid, text, bigint, integer, uuid);
CREATE FUNCTION queue_rows(target_event uuid, wanted text, cursor_id bigint, page integer, only_operator uuid)
RETURNS TABLE (id bigint, quest_id uuid, quest_title_ar text, quest_title_en text, enrollment_id uuid, username text,
               avatar text, body text, points integer, status text, auto boolean, marked boolean, reason text,
               reason_system boolean, created_at timestamptz, reviewed_at timestamptz, seen_at timestamptz,
               kind text, photo_key text, photo_gone boolean, on_screen boolean, resubmit boolean, reason_key text,
               frame text)
LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
BEGIN
  RETURN QUERY
  SELECT s.id, s.quest_id, q.title_ar, q.title_en, s.enrollment_id, p.username,
         worn_avatar(p.id, p.avatar), s.body, s.points, s.status,
         s.auto, s.marked, s.reason, s.reason_system, s.created_at, s.reviewed_at, s.seen_at, s.kind, m.key,
         s.photo_gone_at IS NOT NULL, s.on_screen, coalesce((q.type_config ->> 'resubmit')::boolean, false),
         s.reason_key, worn_frame(p.id)
  FROM submission s
  JOIN quest q ON q.id = s.quest_id
  JOIN enrollment n ON n.id = s.enrollment_id
  JOIN player p ON p.id = n.player_id
  LEFT JOIN media_object m ON m.id = s.photo AND m.event_id = s.event_id
  WHERE s.event_id = target_event
    AND CASE wanted
          WHEN 'pending' THEN s.status = 'pending' AND (cursor_id IS NULL OR s.id > cursor_id)
          WHEN 'unseen' THEN s.auto AND s.status = 'approved' AND s.seen_at IS NULL
                             AND (cursor_id IS NULL OR s.id > cursor_id)
          WHEN 'marked' THEN s.marked AND s.status = 'pending' AND (cursor_id IS NULL OR s.id > cursor_id)
          WHEN 'done' THEN s.status <> 'pending' AND (cursor_id IS NULL OR s.id < cursor_id)
          ELSE false
        END
    AND (only_operator IS NULL OR (n.player_id <> only_operator
                                   AND operator_reviews_quest(target_event, only_operator, s.quest_id)))
  ORDER BY CASE WHEN wanted = 'done' THEN -s.id ELSE s.id END
  LIMIT least(greatest(coalesce(page, 50), 1), 100);
END $$;
REVOKE ALL ON FUNCTION queue_rows(uuid, text, bigint, integer, uuid) FROM PUBLIC;

CREATE FUNCTION event_submissions(target_event uuid, wanted text, cursor_id bigint, page integer)
RETURNS TABLE (id bigint, quest_id uuid, quest_title_ar text, quest_title_en text, enrollment_id uuid, username text,
               avatar text, body text, points integer, status text, auto boolean, marked boolean, reason text,
               reason_system boolean, created_at timestamptz, reviewed_at timestamptz, seen_at timestamptz,
               kind text, photo_key text, photo_gone boolean, on_screen boolean, resubmit boolean, reason_key text,
               frame text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev event := award_event_of(target_event);
BEGIN
  RETURN QUERY SELECT * FROM queue_rows(ev.id, wanted, cursor_id, page, NULL);
END $$;
REVOKE ALL ON FUNCTION event_submissions(uuid, text, bigint, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION event_submissions(uuid, text, bigint, integer) TO questify_app;

CREATE FUNCTION operator_submissions(target_event uuid, cursor_id bigint, page integer)
RETURNS TABLE (id bigint, quest_id uuid, quest_title_ar text, quest_title_en text, enrollment_id uuid, username text,
               avatar text, body text, points integer, status text, auto boolean, marked boolean, reason text,
               reason_system boolean, created_at timestamptz, reviewed_at timestamptz, seen_at timestamptz,
               kind text, photo_key text, photo_gone boolean, on_screen boolean, resubmit boolean, reason_key text,
               frame text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  me uuid := review_operator(target_event);
BEGIN
  RETURN QUERY SELECT * FROM queue_rows(target_event, 'pending', cursor_id, page, me);
END $$;
REVOKE ALL ON FUNCTION operator_submissions(uuid, bigint, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION operator_submissions(uuid, bigint, integer) TO questify_app;

-- ============================================================ the operators' screens in the app

-- Last body: 0189 (LANGUAGE sql). New: the worn character.
CREATE OR REPLACE FUNCTION operator_scan_subject(target uuid, scanned uuid)
RETURNS TABLE (username text, avatar text, full_name text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  SELECT p.username, worn_avatar(p.id, p.avatar), staff_full_name(q.event_id, scanned)
  FROM quest q
  JOIN staff_assignment sa ON sa.event_id = q.event_id AND sa.player_id = app_player_id()
                          AND 'scan_quests' = ANY (sa.abilities)
                          AND (NOT EXISTS (SELECT 1 FROM staff_assignment_quest l WHERE l.assignment_id = sa.id)
                               OR EXISTS (SELECT 1 FROM staff_assignment_quest l
                                          WHERE l.assignment_id = sa.id AND l.quest_id = q.id))
  JOIN enrollment e ON e.event_id = q.event_id AND e.player_id = scanned
  JOIN player p ON p.id = scanned
  WHERE q.id = target;
END $$;

-- Last body: 0246. New: the worn character.
CREATE OR REPLACE FUNCTION operator_find_player(target_event uuid, by_username text, by_phone text,
                                                request uuid DEFAULT NULL)
RETURNS TABLE (enrollment_id uuid, username text, avatar text, active boolean, full_name text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  me         uuid := app_player_id();
  assignment staff_assignment%ROWTYPE;
  hit        boolean;
BEGIN
  SELECT * INTO assignment FROM staff_assignment sa WHERE sa.event_id = target_event AND sa.player_id = me;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not an operator of this event' USING ERRCODE = 'OP403';
  END IF;
  IF NOT ('award' = ANY (assignment.abilities)) THEN
    RAISE EXCEPTION 'awarding is off for this operator' USING ERRCODE = 'OA403';
  END IF;
  IF (by_username IS NULL) = (by_phone IS NULL) THEN
    RAISE EXCEPTION 'search by username or by phone' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  RETURN QUERY
  SELECT n.id, p.username, worn_avatar(p.id, p.avatar), n.status = 'active', staff_full_name(target_event, p.id)
  FROM enrollment n
  JOIN player p ON p.id = n.player_id
  LEFT JOIN player_contact pc ON pc.player_id = p.id
  WHERE n.event_id = target_event AND n.status <> 'removed'
    AND ((by_username IS NOT NULL AND username_fold(p.username) = username_fold(by_username))
         OR (by_phone IS NOT NULL AND pc.phone_e164 = by_phone))
  LIMIT 1;
  hit := FOUND;
  IF by_phone IS NOT NULL THEN
    PERFORM operator_search_audit(assignment.id, 'award', 'phone', hit, request);
  END IF;
END $$;

-- Last body: 0246. New: the worn character. desk_lookup, desk_find and desk_waiting pass its rows on.
CREATE OR REPLACE FUNCTION desk_items(found_n enrollment, me uuid)
RETURNS TABLE (username text, avatar text, active boolean, hold text, redemption_id uuid, kind text, name_ar text,
               name_en text, reserved_at timestamptz, reserved_until timestamptz, ready boolean, offered boolean,
               offer_until timestamptz, rank integer, source text, picture text)
LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
BEGIN
  RETURN QUERY
  SELECT p.username, worn_avatar(p.id, p.avatar), found_n.status IN ('active', 'banned'),
         (SELECT desk_hold(found_n, e) FROM event e WHERE e.id = found_n.event_id),
         d.id, coalesce(r.kind, k.kind, CASE WHEN i.id IS NOT NULL THEN 'item' END),
         coalesce(r.name_ar, k.name_ar, i.name_ar), coalesce(r.name_en, k.name_en, i.name_en), d.created_at,
         d.reserved_until, coalesce(d.collect_until > now(), false),
         coalesce(d.offer_by = me AND d.offer_until > now(), false), CASE WHEN d.offer_by = me THEN d.offer_until END,
         x.rank, CASE WHEN d.id IS NOT NULL THEN redemption_source(d) END, m.key
  FROM player p
  LEFT JOIN redemption d ON d.enrollment_id = found_n.id AND d.status = 'reserved'
  LEFT JOIN reward r ON r.id = d.reward_id
  LEFT JOIN rank_prize k ON k.id = d.rank_prize_id
  LEFT JOIN quest_item i ON i.id = d.quest_item_id
  LEFT JOIN result_place x ON x.redemption_id = d.id
  LEFT JOIN media_object m ON m.id = r.image AND m.event_id = r.event_id AND m.purpose = 'picture' AND m.state = 'stored'
  WHERE p.id = found_n.player_id
  ORDER BY d.created_at, d.id;
END $$;

-- Last body: 0193. New: whose row it is, so that operator_inbox can say what they wear for the rows of its page alone;
-- operator_inbox_count reads every row and needs no picture. No grant, as before.
DROP FUNCTION inbox_rows(uuid, uuid, boolean, boolean);
CREATE FUNCTION inbox_rows(target_event uuid, me uuid, review boolean, help boolean)
RETURNS TABLE (kind text, id bigint, created_at timestamptz, quest_id uuid, quest_title_ar text, quest_title_en text,
               username text, avatar text, preview text, marked boolean, ticket_kind text, has_photo boolean,
               player_id uuid)
LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
BEGIN
  RETURN QUERY
  SELECT 'submission'::text, s.id, s.created_at, s.quest_id, q.title_ar, q.title_en, p.username, p.avatar,
         left(s.body, 120), s.marked, NULL::text, s.photo IS NOT NULL, p.id
  FROM submission s
  JOIN quest q ON q.id = s.quest_id
  JOIN enrollment n ON n.id = s.enrollment_id
  JOIN player p ON p.id = n.player_id
  WHERE review AND s.event_id = target_event AND s.status = 'pending' AND n.player_id <> me
    AND operator_reviews_quest(target_event, me, s.quest_id)
  UNION ALL
  SELECT 'ticket'::text, t.id, t.created_at, t.quest_id, q.title_ar, q.title_en, p.username, p.avatar,
         left(t.body, 120), t.marked, t.kind, t.photo IS NOT NULL, p.id
  FROM ticket t
  JOIN player p ON p.id = t.player_id
  LEFT JOIN quest q ON q.id = t.quest_id
  WHERE help AND t.event_id = target_event AND t.status = 'open' AND operator_sees_ticket(t, me);
END $$;
REVOKE ALL ON FUNCTION inbox_rows(uuid, uuid, boolean, boolean) FROM PUBLIC;

-- Last body: 0193. New: the worn character.
CREATE OR REPLACE FUNCTION operator_inbox(target_event uuid, cursor_position bigint, cursor_kind text,
                                          cursor_id bigint, page integer)
RETURNS TABLE (kind text, id bigint, created_at timestamptz, quest_id uuid, quest_title_ar text, quest_title_en text,
               username text, avatar text, preview text, marked boolean, ticket_kind text, has_photo boolean,
               "position" bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
DECLARE
  seat record;
BEGIN
  SELECT * INTO seat FROM inbox_abilities(target_event);
  RETURN QUERY
  SELECT x.kind, x.id, x.created_at, x.quest_id, x.quest_title_ar, x.quest_title_en, x.username,
         worn_avatar(x.player_id, x.avatar), x.preview, x.marked, x.ticket_kind, x.has_photo,
         (extract(epoch FROM x.created_at) * 1000000)::bigint
  FROM inbox_rows(target_event, seat.me, seat.review, seat.help) x
  WHERE cursor_position IS NULL
     OR ((extract(epoch FROM x.created_at) * 1000000)::bigint, x.kind, x.id)
        > (cursor_position, coalesce(cursor_kind, ''), coalesce(cursor_id, 0))
  ORDER BY x.created_at, x.kind, x.id
  LIMIT least(greatest(coalesce(page, 30), 1), 100);
END $$;

-- Last body: 0193. New: the worn character.
CREATE OR REPLACE FUNCTION operator_ticket(target_event uuid, target bigint)
RETURNS TABLE (id bigint, kind text, quest_id uuid, quest_title_ar text, quest_title_en text, username text,
               avatar text, body text, marked boolean, status text, outcome text, reply text, created_at timestamptz,
               closed_at timestamptz, photo_key text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
DECLARE
  me uuid := help_operator(target_event);
BEGIN
  RETURN QUERY
  SELECT t.id, t.kind, t.quest_id, q.title_ar, q.title_en, p.username,
         worn_avatar(p.id, p.avatar), t.body, t.marked, t.status,
         t.outcome, t.reply, t.created_at, t.closed_at, m.key
  FROM ticket t
  JOIN player p ON p.id = t.player_id
  LEFT JOIN quest q ON q.id = t.quest_id
  LEFT JOIN media_object m ON m.id = t.photo AND m.event_id = t.event_id
  WHERE t.id = target AND t.event_id = target_event AND operator_sees_ticket(t, me)
    AND (t.status = 'open' OR t.answered_by_operator = me);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no such ticket in this event' USING ERRCODE = 'HT404';
  END IF;
END $$;

-- Last body: 0168. New: the worn character.
CREATE OR REPLACE FUNCTION session_check_in(target_session uuid, scanned uuid, scanned_version integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  me         uuid := app_player_id();
  target     event_session;
  assignment staff_assignment;
  ev         event;
  current    integer;
  member     enrollment;
  who        jsonb;
  registered boolean;
  walk       boolean;
  made       uuid;
  paid       integer := 0;
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'no player in this request' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT s.* INTO target FROM event_session s WHERE s.id = target_session FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no such session' USING ERRCODE = 'SS404';
  END IF;
  SELECT sa.* INTO assignment FROM staff_assignment sa
  WHERE sa.event_id = target.event_id AND sa.player_id = me FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not an operator of this event' USING ERRCODE = 'OP403';
  ELSIF NOT ('scan_quests' = ANY (assignment.abilities)) THEN
    RAISE EXCEPTION 'scanning is off for this operator' USING ERRCODE = 'OA403';
  ELSIF EXISTS (SELECT 1 FROM staff_assignment_quest q WHERE q.assignment_id = assignment.id) THEN
    RAISE EXCEPTION 'this operator works quest stations' USING ERRCODE = 'OS403';
  ELSIF scanned = me THEN
    RAISE EXCEPTION 'an operator cannot scan their own code' USING ERRCODE = 'OY409';
  END IF;
  PERFORM ensure_rehearsal_wiped(target.event_id);
  SELECT e.* INTO ev FROM event e WHERE e.id = target.event_id;
  IF NOT feature_enabled(ev, 'agenda') THEN
    RAISE EXCEPTION 'the agenda is switched off' USING ERRCODE = 'AG403', DETAIL = 'feature_off';
  END IF;
  SELECT p.my_qr_version INTO current FROM player p WHERE p.id = scanned;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not in this event' USING ERRCODE = 'QC404';
  ELSIF current IS DISTINCT FROM scanned_version THEN
    RAISE EXCEPTION 'an earlier My QR' USING ERRCODE = 'OM422';
  END IF;
  SELECT n.* INTO member FROM enrollment n WHERE n.event_id = target.event_id AND n.player_id = scanned;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not in this event' USING ERRCODE = 'QC404';
  ELSIF member.status <> 'active' THEN
    RAISE EXCEPTION 'the enrollment is not active' USING ERRCODE = 'QC403', DETAIL = member.status;
  ELSIF NOT EXISTS (SELECT 1 FROM player p WHERE p.id = scanned AND p.status = 'active') THEN
    RAISE EXCEPTION 'the account is not active' USING ERRCODE = 'QC403', DETAIL = 'account';
  ELSIF NOT (CASE WHEN member.joined_via IS NOT DISTINCT FROM 'rehearsal'
                  THEN play_phase(ev, member) IS NOT NULL
                  ELSE event_status_now(ev.status, ev.starts_at, ev.ends_at) IN ('scheduled', 'live') END) THEN
    RAISE EXCEPTION 'the event is not open' USING ERRCODE = 'QN403', DETAIL = 'event_not_live';
  END IF;
  SELECT jsonb_build_object('username', p.username, 'avatar', worn_avatar(p.id, p.avatar),
                            'fullName', staff_full_name(target.event_id, scanned))
  INTO who FROM player p WHERE p.id = scanned;
  IF now() < target.starts_at - interval '1 hour' THEN
    RETURN jsonb_build_object('outcome', 'too_early', 'player', who);
  ELSIF now() >= target.ends_at THEN
    RETURN jsonb_build_object('outcome', 'ended', 'player', who);
  ELSIF EXISTS (SELECT 1 FROM session_attendance a WHERE a.session_id = target.id AND a.player_id = scanned) THEN
    RETURN jsonb_build_object('outcome', 'already', 'points', session_points_held(target.id, member.id), 'player', who);
  END IF;
  registered := EXISTS (SELECT 1 FROM session_registration r WHERE r.session_id = target.id AND r.player_id = scanned);
  IF target.access = 'registration' AND NOT registered AND NOT target.walk_ins THEN
    RETURN jsonb_build_object('outcome', 'not_registered', 'player', who);
  END IF;
  walk := target.access = 'registration' AND NOT registered;
  INSERT INTO session_attendance (organizer_id, event_id, session_id, enrollment_id, player_id, operator_id, walk_in)
  VALUES (target.organizer_id, target.event_id, target.id, member.id, scanned, me, walk)
  ON CONFLICT (session_id, player_id) DO NOTHING
  RETURNING id INTO made;
  IF made IS NULL THEN
    RETURN jsonb_build_object('outcome', 'already', 'points', session_points_held(target.id, member.id), 'player', who);
  END IF;
  IF target.points > 0 AND member_may_play(ev, member) THEN
    -- A plain insert: a second entry for the pair is a broken invariant and must fail loudly (23505).
    INSERT INTO ledger_entry (organizer_id, event_id, enrollment_id, kind, score_delta, balance_delta, actor,
                              operator_id, session_id)
    VALUES (target.organizer_id, target.event_id, member.id, 'session', target.points, target.points, 'operator', me,
            target.id);
    paid := target.points;
    PERFORM ranking_repair_mark(ev.id);
  END IF;
  RETURN jsonb_build_object('outcome', 'checked_in', 'walkIn', walk, 'points', paid, 'player', who);
END $$;

-- ============================================================ two players who met

-- Last body: 0049 (LANGUAGE sql). New: the worn character. meet_player passes its row on.
CREATE OR REPLACE FUNCTION meet_answer(met meeting, replay boolean)
RETURNS TABLE (completion_id bigint, points bigint, occurrence integer, score bigint, balance bigint,
               replayed boolean, quest_id uuid, other_completion bigint, other_player uuid, other_username text,
               other_avatar text)
LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  SELECT c.id, l.score_delta, c.occurrence, n.score, n.balance, replay, c.quest_id, met.shown_completion, bp.id,
         bp.username, worn_avatar(bp.id, bp.avatar)
  FROM quest_completion c
  JOIN ledger_entry l ON l.completion_id = c.id AND l.kind = 'quest'
  JOIN enrollment n ON n.id = c.enrollment_id
  JOIN enrollment bn ON bn.id = met.shown_enrollment
  JOIN player bp ON bp.id = bn.player_id
  WHERE c.id = met.scanner_completion;
END $$;

-- Last body: 0049 (LANGUAGE sql). New: the worn character; nobody while the code waits.
CREATE OR REPLACE FUNCTION meet_pass_state(pass bigint)
RETURNS TABLE (state text, username text, avatar text, points bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  SELECT CASE WHEN m.id IS NOT NULL THEN 'used'
              WHEN p.ended_at IS NOT NULL OR p.expires_at <= now() THEN 'expired'
              ELSE 'open' END,
         ap.username, worn_avatar(ap.id, ap.avatar), l.score_delta
  FROM meet_pass p
  JOIN enrollment n ON n.id = p.enrollment_id AND n.player_id = app_player_id()
  LEFT JOIN meeting m ON m.pass_id = p.id
  LEFT JOIN enrollment an ON an.id = m.scanner_enrollment
  LEFT JOIN player ap ON ap.id = an.player_id
  LEFT JOIN ledger_entry l ON l.completion_id = m.shown_completion AND l.kind = 'quest'
  WHERE p.id = pass;
END $$;

-- ============================================================ Questify's console, and its ranking by XP

-- Last body: 0118. New: the worn character and its frame.
CREATE OR REPLACE FUNCTION console_player_search(search_by text, q text, request uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  me    uuid := console_admin();
  key     text := btrim(coalesce(q, ''));
  -- The folded prefix with LIKE's own characters escaped (a username may hold `_`).
  pattern text := replace(replace(replace(username_fold(key), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  hits    jsonb;
BEGIN
  IF search_by NOT IN ('username', 'phone', 'email') OR char_length(key) NOT BETWEEN 3 AND 254
     OR (search_by = 'phone' AND key !~ '^\+966[0-9]{9}$') THEN
    RAISE EXCEPTION 'a username of 3 or more characters, a phone or an email is required' USING ERRCODE = 'PA400';
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'id', m.id, 'username', m.username, 'avatar', worn_avatar(m.id, m.avatar), 'frame', worn_frame(m.id),
           'status', m.status, 'createdAt', m.created_at,
           'contacts', contact_masked(m.phone_e164, m.email)) ORDER BY m.ord, m.id), '[]'::jsonb)
    INTO hits
    FROM (SELECT p.id, p.username, p.avatar, p.status, p.created_at, pc.phone_e164, pc.email,
                 username_fold(p.username) AS ord
          FROM (SELECT x.id FROM player x
                WHERE search_by = 'username' AND x.username IS NOT NULL
                  AND username_fold(x.username) LIKE pattern
                UNION ALL
                SELECT c.player_id FROM player_contact c WHERE search_by = 'phone' AND c.phone_e164 = key
                UNION ALL
                SELECT c.player_id FROM player_contact c WHERE search_by = 'email' AND c.email = lower(key)) f
          JOIN player p ON p.id = f.id
          LEFT JOIN player_contact pc ON pc.player_id = p.id
          WHERE p.status <> 'deleted'
          ORDER BY username_fold(p.username), p.id
          LIMIT 20) m;
  INSERT INTO audit_log (actor_type, actor_id, action, target_type, after, request_id)
  VALUES ('admin', me, 'console.players_search', 'player',
          jsonb_build_object('by', search_by, 'count', jsonb_array_length(hits),
                             'playerIds', (SELECT coalesce(jsonb_agg(x -> 'id'), '[]'::jsonb)
                                           FROM jsonb_array_elements(hits) x)),
          request);
  RETURN hits;
END $$;

-- Last body: 0243. New: the worn character and its frame.
CREATE OR REPLACE FUNCTION console_player_record(target uuid, request uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  me     uuid := console_admin();
  p      player;
  answer jsonb;
BEGIN
  SELECT x.* INTO p FROM player x WHERE x.id = target;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no such player' USING ERRCODE = 'PA404';
  END IF;
  IF p.status = 'deleted' THEN
    answer := jsonb_build_object('player', jsonb_build_object('id', p.id, 'status', p.status,
                                                              'createdAt', p.created_at, 'deletedAt', p.deleted_at));
  ELSE
    answer := jsonb_build_object(
      'player', jsonb_build_object(
        'id', p.id, 'username', p.username, 'avatar', worn_avatar(p.id, p.avatar), 'frame', worn_frame(p.id),
        'status', p.status, 'createdAt', p.created_at,
        'level', coalesce((SELECT xp_level_of(x.xp) FROM player_xp x WHERE x.player_id = p.id), 1),
        'xp', coalesce((SELECT x.xp FROM player_xp x WHERE x.player_id = p.id), 0)),
      'contacts', coalesce((SELECT contact_masked(pc.phone_e164, pc.email)
                            FROM player_contact pc WHERE pc.player_id = p.id),
                           jsonb_build_object('phone', NULL, 'email', NULL)),
      'contactChanges', coalesce((SELECT jsonb_agg(jsonb_build_object('at', c.at,
                                                                      'channel', c.after ->> 'channel',
                                                                      'kind', c.after ->> 'kind')
                                                   ORDER BY c.at DESC, c.id DESC)
                                  FROM (SELECT * FROM audit_log a
                                        WHERE a.action = 'player.contact_change' AND a.target_id = p.id::text
                                        ORDER BY a.at DESC, a.id DESC LIMIT 10) c), '[]'::jsonb),
      'usernames', coalesce((SELECT jsonb_agg(jsonb_build_object('username', h.username, 'reason', h.reason,
                                                                 'changedAt', h.changed_at)
                                              ORDER BY h.changed_at DESC, h.id DESC)
                             FROM (SELECT * FROM username_history u WHERE u.player_id = p.id
                                   ORDER BY u.changed_at DESC, u.id DESC LIMIT 50) h), '[]'::jsonb),
      'events', console_player_events(p.id),
      'achievements', console_player_tiers(p.id),
      'sessions', (SELECT count(DISTINCT r.family)::integer FROM player_refresh r
                   WHERE r.player_id = p.id AND r.revoked_at IS NULL AND r.expires_at > now()
                     AND r.created_at > coalesce(p.tokens_valid_after, '-infinity'::timestamptz)),
      'actions', coalesce((SELECT jsonb_agg(jsonb_build_object(
                                    'id', a.id, 'kind', a.kind, 'reasonCode', a.reason_code, 'note', a.note,
                                    'fromUsername', a.from_username, 'toUsername', a.to_username,
                                    'by', s.email, 'at', a.created_at) ORDER BY a.created_at DESC, a.id)
                           FROM (SELECT * FROM player_admin_action x WHERE x.player_id = p.id
                                 ORDER BY x.created_at DESC LIMIT 100) a
                           JOIN staff_user s ON s.id = a.admin_id), '[]'::jsonb))
      || console_player_flags_reports(p.id);
  END IF;
  answer := answer || jsonb_build_object('legalRequests', console_player_legal(p.id));
  INSERT INTO audit_log (actor_type, actor_id, action, target_type, target_id, request_id)
  VALUES ('admin', me, 'console.player_read', 'player', p.id::text, request);
  RETURN answer;
END $$;

-- Last body: 0072 (LANGUAGE sql). New: the worn character as the picture; `equipment` stays beside it.
CREATE OR REPLACE FUNCTION xp_board_row(who uuid, place bigint, amount bigint) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
DECLARE
  answer jsonb;
BEGIN
  SELECT jsonb_build_object(
    'rank', place, 'username', p.username, 'avatar', worn_avatar(p.id, p.avatar),
    'equipment', jsonb_build_object('character', item_json(eq.character_id), 'frame', item_json(eq.frame_id),
                                    'title', item_json(eq.title_id)),
    'xp', amount, 'level', x.level)
  INTO answer
  FROM player p JOIN player_xp x ON x.player_id = p.id LEFT JOIN player_equipment eq ON eq.player_id = p.id
  WHERE p.id = who;
  RETURN answer;
END $$;
