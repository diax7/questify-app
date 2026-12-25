-- What operator mode and the console's first page still asked for (order server-extras, points I to K): the award form
-- says what kind each quest is; a station when its quest opens and closes, so one that is still shut is seen before its
-- first scan; and the queue of reported items by when the first of them is due.
-- No table, index, trigger, policy or table grant changes.
SET LOCAL lock_timeout = '10s';

-- ================================================================ the award form
-- As 0055 with `type`. The output changed: DROP and CREATE. In PL/pgSQL now, so its plan is kept.
DROP FUNCTION operator_award_quests(uuid);
CREATE FUNCTION operator_award_quests(target_event uuid)
  RETURNS TABLE (quest_id uuid, title_ar text, title_en text, points integer, type text)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  RETURN QUERY
  SELECT q.id, q.title_ar, q.title_en, q.points, q.type
  FROM staff_assignment sa
  JOIN quest q ON q.event_id = sa.event_id
  LEFT JOIN category c ON c.id = q.category_id
  WHERE sa.event_id = target_event AND sa.player_id = app_player_id() AND 'award' = ANY (sa.abilities)
    AND q.visible AND (q.opens_at IS NULL OR q.opens_at <= now()) AND (q.closes_at IS NULL OR q.closes_at > now())
    AND (NOT EXISTS (SELECT 1 FROM staff_assignment_quest s WHERE s.assignment_id = sa.id)
         OR q.id IN (SELECT s.quest_id FROM staff_assignment_quest s WHERE s.assignment_id = sa.id))
    AND quest_community_lock(q) IS NULL AND flash_shown(q)
  ORDER BY c.position NULLS LAST, q.position, q.id;
END $$;
REVOKE ALL ON FUNCTION operator_award_quests(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION operator_award_quests(uuid) TO questify_app;

-- ================================================================ the stations
-- As 0042 with `opens_at` and `closes_at`: a scan counts from the first and before the second, NULL without such a
-- time. They are the times quest_open_check reads: a quest waits for its own opening and for its category's, so the
-- later one counts (greatest() leaves a NULL out); only the quest itself closes. A pause, a community goal and what a
-- player has to do first have no time and stay the scan's to say. The output changed: DROP and CREATE.
DROP FUNCTION operator_stations(uuid);
CREATE FUNCTION operator_stations(target_event uuid)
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
  WHERE q.event_id = target_event AND q.type IN ('scan_qr', 'challenge') AND 'my_qr' = ANY (q.verification)
    AND (NOT EXISTS (SELECT 1 FROM staff_assignment_quest s WHERE s.assignment_id = assignment.id)
         OR q.id IN (SELECT s.quest_id FROM staff_assignment_quest s WHERE s.assignment_id = assignment.id))
  GROUP BY q.id, c.position, c.opens_at
  ORDER BY c.position NULLS LAST, q.position, q.id;
END $$;
REVOKE ALL ON FUNCTION operator_stations(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION operator_stations(uuid) TO questify_app;

-- ================================================================ the console's queues
-- As 0220 with `dueAt` of the reported items: the earliest time an open report is due by, NULL when none is open.
CREATE OR REPLACE FUNCTION console_queues() RETURNS jsonb
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM console_admin();
  RETURN jsonb_build_object(
    'activation', (SELECT jsonb_build_object('count', count(*), 'oldestAt', min(r.requested_at))
                   FROM event_activation_request r WHERE r.state = 'pending'),
    'features', (SELECT jsonb_build_object('count', count(*), 'oldestAt', min(r.requested_at))
                 FROM feature_request r
                 WHERE r.status = 'open'
                   AND NOT EXISTS (SELECT 1 FROM event_entitlement x
                                   WHERE x.event_id = r.event_id AND x.feature = r.feature)),
    'invitations', (SELECT jsonb_build_object('count', count(*), 'oldestAt', min(c.requested_at))
                    FROM invitation_campaign c WHERE c.state = 'requested'),
    'reports', (SELECT jsonb_build_object('count', count(*), 'oldestAt', min(g.oldest), 'dueAt', min(g.due),
                                          'urgent', count(*) FILTER (WHERE g.urgent))
                FROM (SELECT min(r.created_at) AS oldest, min(r.due_at) AS due, bool_or(r.urgent) AS urgent
                      FROM content_report r WHERE r.status = 'open' GROUP BY r.target_kind, r.target_id) g),
    'flags', (SELECT jsonb_build_object('count', count(*), 'oldestAt', min(f.raised_at))
              FROM flag f WHERE f.status = 'open'),
    'tickets', (SELECT jsonb_build_object('count', count(*), 'oldestAt', min(t.created_at))
                FROM ticket t WHERE t.queue = 'questify' AND t.status = 'open'));
END $$;
REVOKE ALL ON FUNCTION console_queues() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION console_queues() TO questify_app;
