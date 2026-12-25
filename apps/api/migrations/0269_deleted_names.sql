-- The history names what was deleted (FR-1029): a map, a session, a sponsor, a community goal and a souvenir leave
-- their name in the record of their deletion, as a quest, a category and a reward do. It went with the row before.
SET LOCAL lock_timeout = '10s';

-- Only the names of the thing itself: never a description, never a player.
CREATE OR REPLACE FUNCTION map_delete(target_event uuid, target_map uuid, request uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev    event := map_event_for_write(target_event);
  lost  integer;
  names jsonb;
BEGIN
  SELECT count(*)::integer INTO lost FROM map_pin p WHERE p.map_id = target_map AND p.event_id = ev.id;
  DELETE FROM event_map m WHERE m.id = target_map AND m.event_id = ev.id
  RETURNING jsonb_build_object('nameAr', m.name_ar, 'nameEn', m.name_en) INTO names;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no such map in this event' USING ERRCODE = 'MP404';
  END IF;
  UPDATE event_map m SET position = r.slot
  FROM (SELECT x.id, (row_number() OVER (ORDER BY x.position, x.created_at, x.id))::integer AS slot
        FROM event_map x WHERE x.event_id = ev.id) r
  WHERE m.id = r.id AND m.position <> r.slot;
  INSERT INTO audit_log (actor_type, actor_id, organizer_id, event_id, action, target_type, target_id, before, after,
                         request_id)
  VALUES ('staff', app_staff_user_id(), ev.organizer_id, ev.id, 'map.delete', 'event_map', target_map::text,
          names, jsonb_build_object('pins', lost), request);
  RETURN lost;
END $$;

CREATE OR REPLACE FUNCTION session_delete(target_event uuid, target_session uuid, request uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev         event := award_event_of(target_event);
  existing   event_session;
  registered integer;
BEGIN
  PERFORM 1 FROM event e WHERE e.id = ev.id FOR SHARE;
  ev := award_event_of(target_event);
  SELECT s.* INTO existing FROM event_session s WHERE s.id = target_session AND s.event_id = ev.id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no such session in this event' USING ERRCODE = 'SS404';
  ELSIF ev.status = 'archived' THEN
    RAISE EXCEPTION 'the event is archived' USING ERRCODE = 'PE409', DETAIL = 'event_closed';
  ELSIF EXISTS (SELECT 1 FROM session_attendance a WHERE a.session_id = existing.id)
        OR EXISTS (SELECT 1 FROM ledger_entry l WHERE l.session_id = existing.id) THEN
    RAISE EXCEPTION 'players were checked in' USING ERRCODE = 'PS409', DETAIL = 'has_attendance';
  END IF;
  SELECT count(*)::integer INTO registered FROM session_registration r WHERE r.session_id = existing.id;
  DELETE FROM event_session WHERE id = existing.id;
  INSERT INTO audit_log (actor_type, actor_id, organizer_id, event_id, action, target_type, target_id, before, after,
                         request_id)
  VALUES ('staff', app_staff_user_id(), ev.organizer_id, ev.id, 'session.delete', 'event_session', existing.id::text,
          jsonb_build_object('nameAr', existing.title_ar, 'nameEn', existing.title_en),
          jsonb_build_object('registrations', registered), request);
  RETURN registered;
END $$;

CREATE OR REPLACE FUNCTION sponsor_delete(target_event uuid, target_sponsor uuid, request uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev    event := sponsor_event_for_write(target_event);
  lost  integer;
  names jsonb;
BEGIN
  SELECT count(*)::integer INTO lost FROM sponsor_tag t
  WHERE t.sponsor_id = target_sponsor AND t.event_id = ev.id
    AND (t.kind <> 'reward' OR EXISTS (SELECT 1 FROM reward r WHERE r.id = t.reward_id AND r.status = 'active'));
  DELETE FROM sponsor s WHERE s.id = target_sponsor AND s.event_id = ev.id
  RETURNING jsonb_build_object('nameAr', s.name_ar, 'nameEn', s.name_en) INTO names;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no such sponsor in this event' USING ERRCODE = 'SO404';
  END IF;
  INSERT INTO audit_log (actor_type, actor_id, organizer_id, event_id, action, target_type, target_id, before, after,
                         request_id)
  VALUES ('staff', app_staff_user_id(), ev.organizer_id, ev.id, 'sponsor.delete', 'sponsor', target_sponsor::text,
          names, jsonb_build_object('tags', lost), request);
  RETURN lost;
END $$;

CREATE OR REPLACE FUNCTION delete_community_goal(target_event uuid, target_goal uuid, request uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev  event := award_event_of(target_event);
  old community_goal%ROWTYPE;
BEGIN
  PERFORM ensure_rehearsal_wiped(ev.id);
  PERFORM pg_advisory_xact_lock(hashtextextended('community_goal:' || ev.id, 0));
  SELECT g.* INTO old FROM community_goal g WHERE g.id = target_goal AND g.event_id = ev.id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no such community goal in this event' USING ERRCODE = 'GN404';
  END IF;
  IF community_started(old) THEN
    RAISE EXCEPTION 'a started goal stays' USING ERRCODE = 'GL409', DETAIL = 'goal_started';
  END IF;
  DELETE FROM community_goal g WHERE g.id = old.id;
  INSERT INTO audit_log (actor_type, actor_id, organizer_id, event_id, action, target_type, target_id, before,
                         request_id)
  VALUES ('staff', app_staff_user_id(), ev.organizer_id, ev.id, 'community.goal_delete', 'community_goal',
          old.id::text, jsonb_build_object('nameAr', old.title_ar, 'nameEn', old.title_en, 'measure', old.measure,
                                           'target', old.target), request);
END $$;

CREATE OR REPLACE FUNCTION souvenir_action(target_event uuid, target_rule uuid, action text, request uuid,
                                           expected uuid[] DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev    event := souvenir_event(target_event, true);
  r     souvenir_rule;
  names jsonb := '{}';
BEGIN
  IF souvenir_replay(ev, action, jsonb_build_object('rule', target_rule, 'targets', expected), request) IS NOT NULL THEN
    RETURN;
  END IF;
  SELECT * INTO r FROM souvenir_rule sr WHERE sr.id = target_rule AND sr.event_id = ev.id FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no such souvenir' USING ERRCODE = 'AN404';
  END IF;
  IF action = 'activate' AND r.status = 'draft' THEN
    IF r.audience = 'rank' AND EXISTS (SELECT 1 FROM event_result x WHERE x.event_id = ev.id) THEN
      RAISE EXCEPTION 'results final' USING ERRCODE = 'SV409', DETAIL = 'results_final';
    END IF;
    IF r.audience IN ('category', 'all') THEN
      INSERT INTO souvenir_target (rule_id, event_id, quest_id)
      SELECT r.id, ev.id, q.id FROM quest q
      WHERE q.event_id = ev.id AND (r.audience = 'all' OR q.category_id = r.category_id)
        AND q.visible AND NOT q.flash AND NOT is_live_poll(q.type, q.type_config) AND NOT quest_lock_missed(q);
      IF NOT FOUND THEN
        RAISE EXCEPTION 'no eligible quests' USING ERRCODE = 'SV409', DETAIL = 'souvenir_empty';
      END IF;
      IF expected IS NOT NULL AND (ARRAY(SELECT t.quest_id FROM souvenir_target t WHERE t.rule_id = r.id ORDER BY 1))
         IS DISTINCT FROM (ARRAY(SELECT unnest(expected) ORDER BY 1)) THEN
        RAISE EXCEPTION 'souvenir targets changed' USING ERRCODE = 'SV409', DETAIL = 'souvenir_changed';
      END IF;
    END IF;
    UPDATE souvenir_rule SET status = 'active', activated_at = now() WHERE id = r.id;
    -- One pass over existing members; a rank rule has no confirmed place yet and its result_place trigger delivers.
    IF r.audience <> 'rank' THEN
      INSERT INTO souvenir_scan (rule_id) VALUES (r.id);
    END IF;
  ELSIF action = 'stop' AND r.status = 'active' THEN
    UPDATE souvenir_rule SET status = 'stopped', stopped_at = now() WHERE id = r.id;
    DELETE FROM souvenir_scan WHERE rule_id = r.id;
  ELSIF action = 'delete' AND r.status = 'draft' THEN
    DELETE FROM souvenir_target WHERE rule_id = r.id;
    DELETE FROM souvenir_rule WHERE id = r.id;
    DELETE FROM item i WHERE i.id = r.item_id
    RETURNING jsonb_build_object('nameAr', i.name_ar, 'nameEn', i.name_en) INTO names;
  ELSE
    RAISE EXCEPTION 'souvenir frozen' USING ERRCODE = 'SV409', DETAIL = 'souvenir_locked';
  END IF;
  PERFORM souvenir_audit(ev, 'souvenir.' || action, r.id, request, jsonb_build_object('status', r.status,
    'audience', r.audience, 'categoryId', r.category_id, 'rankFrom', r.rank_from, 'rankTo', r.rank_to)
    || coalesce(names, '{}'));
  PERFORM souvenir_remember(ev, action, jsonb_build_object('rule', target_rule, 'targets', expected), request, r.id);
END $$;
