-- A locked quest's facts stay with it (after the code review of 0216; plan docs/plans/2026-12-24-player-server.md section 9).
-- Functions only, no table is locked.

-- ================================================================ a report of a locked quest
-- A player gets the text of each report they made back in their own data export (0129). So a report keeps a quest's place and
-- tip only when its reporter could read them: `reader` is the reporting member, and a quest that is locked for them
-- (`category_lock`, the rule their quest list shows) gives neither. Without a reader it is Questify's own console, which
-- reads the target as it is now, whole.
DROP FUNCTION report_snapshot(text, uuid);
CREATE FUNCTION report_snapshot(target_kind text, target uuid, reader uuid) RETURNS jsonb
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
#variable_conflict use_column
DECLARE
  found_snapshot jsonb;
BEGIN
  SELECT CASE target_kind
    WHEN 'quest' THEN (SELECT jsonb_build_object('title', report_pair(q.title_ar, q.title_en, 120),
                                                 'text', report_pair(
                                                   report_quest_text(q.description_ar, CASE WHEN f.read THEN q.place_ar END,
                                                                     CASE WHEN f.read THEN q.tip_ar END),
                                                   report_quest_text(q.description_en, CASE WHEN f.read THEN q.place_en END,
                                                                     CASE WHEN f.read THEN q.tip_en END), 380))
                       FROM quest q
                       CROSS JOIN LATERAL (SELECT reader IS NULL OR category_lock(q, reader) IS NULL AS read OFFSET 0) f
                       WHERE q.id = target)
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
REVOKE ALL ON FUNCTION report_snapshot(text, uuid, uuid) FROM PUBLIC;

-- As 0195, naming the reporter.
CREATE OR REPLACE FUNCTION report_content(target_kind text, target uuid, chosen_name text, in_event uuid, why text, note text)
  RETURNS text
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  me      uuid := app_player_id();
  ev_id   uuid;
  mine    enrollment;
  theirs  enrollment;
  named   uuid := target;
  cleaned text;
  shot    jsonb;
  made    uuid;
BEGIN
  IF me IS NULL OR app_device_id() IS NOT NULL
     OR NOT EXISTS (SELECT 1 FROM player p WHERE p.id = me AND p.status = 'active') THEN
    RAISE EXCEPTION 'no player in this request' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF target_kind IS NULL OR target_kind NOT IN ('quest', 'reward', 'announcement', 'category', 'session', 'sponsor',
                                                'event', 'username', 'media')
     OR why IS NULL OR why NOT IN ('offensive', 'hateful', 'sexual', 'spam', 'misleading', 'other') THEN
    RAISE EXCEPTION 'a kind and a reason from the lists' USING ERRCODE = 'RP422';
  END IF;
  IF note IS NOT NULL AND btrim(note) <> '' THEN
    cleaned := clean_submission_text(note);
    IF char_length(cleaned) > 500 THEN
      RAISE EXCEPTION 'a note of at most 500 characters' USING ERRCODE = 'RP422';
    END IF;
  END IF;
  IF target_kind = 'username' THEN
    SELECT p.id INTO named FROM player p
    WHERE username_fold(p.username) = username_fold(chosen_name) AND p.status = 'active' AND p.id <> me;
    ev_id := in_event;
  ELSE
    ev_id := report_event(target_kind, target);
  END IF;
  IF ev_id IS NOT NULL THEN
    SELECT n.* INTO mine FROM enrollment n WHERE n.event_id = ev_id AND n.player_id = me AND n.status = 'active';
  END IF;
  IF named IS NULL OR (ev_id IS NULL AND (target_kind <> 'username' OR in_event IS NOT NULL))
     OR (ev_id IS NOT NULL AND mine.id IS NULL) THEN
    RAISE EXCEPTION 'nothing to report there' USING ERRCODE = 'RP404';
  END IF;
  IF target_kind = 'username' AND ev_id IS NOT NULL THEN
    SELECT n.* INTO theirs FROM enrollment n WHERE n.event_id = ev_id AND n.player_id = named AND n.status = 'active';
    IF theirs.id IS NULL THEN
      RAISE EXCEPTION 'nothing to report there' USING ERRCODE = 'RP404';
    END IF;
  ELSIF target_kind <> 'username' AND NOT report_target_seen(target_kind, target, mine) THEN
    RAISE EXCEPTION 'nothing to report there' USING ERRCODE = 'RP404';
  END IF;

  -- One reporter at a time: the duplicate check and the caps hold under concurrent reports.
  PERFORM pg_advisory_xact_lock(hashtextextended('content_report:' || me, 0));
  IF EXISTS (SELECT 1 FROM content_report r
             WHERE r.reporter_id = me AND r.target_kind = report_content.target_kind AND r.target_id = named
               AND r.status = 'open') THEN
    RETURN 'already_reported';
  END IF;
  PERFORM report_caps(me);
  shot := report_snapshot(target_kind, named, mine.id);
  INSERT INTO content_report (reporter_id, event_id, target_kind, target_id, snapshot, reason, note, marked)
  VALUES (me, ev_id, target_kind, named, shot, why, cleaned, cleaned IS NOT NULL AND text_marked(cleaned))
  RETURNING id INTO made;
  IF theirs.id IS NOT NULL THEN
    PERFORM report_open_ticket(me, mine, theirs.id, why, made);
  END IF;
  RETURN 'reported';
END $$;

-- As 0130, for the console: no reader.
CREATE OR REPLACE FUNCTION console_report(target_kind text, target uuid, request uuid) RETURNS jsonb
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  me     uuid := console_admin();
  ev_id  uuid;
  result jsonb;
BEGIN
  SELECT r.event_id INTO ev_id FROM content_report r
  WHERE r.target_kind = console_report.target_kind AND r.target_id = target
  ORDER BY r.created_at DESC LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no reports for this target' USING ERRCODE = 'QA404';
  END IF;
  SELECT jsonb_build_object(
    'kind', target_kind, 'targetId', target,
    'current', report_snapshot(target_kind, target, NULL),
    'player', CASE WHEN target_kind = 'username' THEN
                (SELECT jsonb_build_object('id', p.id, 'status', p.status) FROM player p WHERE p.id = target) END,
    'event', (SELECT jsonb_build_object('id', e.id, 'name', report_pair(e.name_ar, e.name_en, 120),
                                        'organizer', o.name, 'suspended', event_suspended(e.id))
              FROM event e JOIN organizer o ON o.id = e.organizer_id WHERE e.id = coalesce(ev_id,
                report_event(target_kind, target))),
    'hold', (SELECT jsonb_build_object('id', h.id, 'reasonCode', h.reason_code, 'note', h.note, 'heldAt', h.held_at)
             FROM content_hold h WHERE h.kind = target_kind AND h.target_id = target AND h.released_at IS NULL),
    'reports', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'id', x.id, 'reason', x.reason, 'note', x.note, 'marked', x.marked, 'status', x.status,
               'outcome', x.outcome, 'createdAt', x.created_at, 'handledAt', x.handled_at, 'snapshot', x.snapshot,
               'urgent', x.urgent, 'dueAt', x.due_at,
               'reporter', (SELECT p.username FROM player p WHERE p.id = x.reporter_id))
             ORDER BY x.created_at DESC, x.id DESC)
      FROM (SELECT r.* FROM content_report r
            WHERE r.target_kind = console_report.target_kind AND r.target_id = target
            ORDER BY r.created_at DESC, r.id DESC LIMIT 200) x), '[]'::jsonb))
  INTO result;
  INSERT INTO audit_log (actor_type, actor_id, organizer_id, event_id, action, target_type, target_id, request_id)
  VALUES ('admin', me, (SELECT e.organizer_id FROM event e WHERE e.id = ev_id), ev_id, 'console.report_read',
          target_kind, target::text, request);
  RETURN result;
END $$;

-- ================================================================ the public list
-- As 0216. A category that opens after another one shows no facts here at all. Before, it did when the other one was hidden or
-- for some players only: a player who had it locked could read them in the public list.
CREATE OR REPLACE FUNCTION public_event_quests(code text)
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
  -- locked for anybody who joins now or is in already; asked only of a quest that has something to say
  CROSS JOIN LATERAL (SELECT CASE WHEN c.unlock_after IS NOT NULL OR num_nonnulls(q.place_ar, q.place_en, q.minutes) = 0
                                  THEN false
                                  ELSE category_rule_lock(q, NULL::uuid) IS NULL END AS free OFFSET 0) f
  ORDER BY c.position, c.id, q.position, q.id;
END $$;
