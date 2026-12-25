-- What a review queue and a refused player still asked for (order server-extras, points 7 and 8). A queue row says whether its
-- quest lets the player send again after a rejection (ADR-085); one of the four usual reasons is kept as a key beside its
-- text, so every player reads it in their own language. Free text has no key and stays as it was written.

SET LOCAL lock_timeout = '10s';

-- ================================================================ the usual reason beside the text
ALTER TABLE submission ADD COLUMN reason_key text
  CONSTRAINT submission_reason_key_known CHECK (reason_key IN ('unclear', 'wrong', 'repeat', 'rules')),
  ADD CONSTRAINT submission_reason_key_beside
    CHECK (reason_key IS NULL OR (status = 'rejected' AND reason IS NOT NULL AND NOT reason_system));

-- Where the text goes (an erasure, erase_rows), its key goes too.
CREATE FUNCTION submission_reason_key_forget() RETURNS trigger
  LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  NEW.reason_key := NULL;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION submission_reason_key_forget() FROM PUBLIC;
CREATE TRIGGER submission_reason_key_forget BEFORE UPDATE OF reason ON submission
  FOR EACH ROW WHEN (NEW.reason IS NULL AND NEW.reason_key IS NOT NULL)
  EXECUTE FUNCTION submission_reason_key_forget();

-- ================================================================ the queues
DROP FUNCTION event_submissions(uuid, text, bigint, integer);
DROP FUNCTION operator_submissions(uuid, bigint, integer);
DROP FUNCTION queue_rows(uuid, text, bigint, integer, uuid);

-- As 0196 with `resubmit` and `reason_key`. Internal: its callers checked the seat.
CREATE FUNCTION queue_rows(target_event uuid, wanted text, cursor_id bigint, page integer, only_operator uuid)
  RETURNS TABLE (id bigint, quest_id uuid, quest_title_ar text, quest_title_en text, enrollment_id uuid, username text,
                 avatar text, body text, points integer, status text, auto boolean, marked boolean, reason text,
                 reason_system boolean, created_at timestamptz, reviewed_at timestamptz, seen_at timestamptz, kind text,
                 photo_key text, photo_gone boolean, on_screen boolean, resubmit boolean, reason_key text)
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
BEGIN
  RETURN QUERY
  SELECT s.id, s.quest_id, q.title_ar, q.title_en, s.enrollment_id, p.username, p.avatar, s.body, s.points, s.status,
         s.auto, s.marked, s.reason, s.reason_system, s.created_at, s.reviewed_at, s.seen_at, s.kind, m.key,
         s.photo_gone_at IS NOT NULL, s.on_screen, coalesce((q.type_config ->> 'resubmit')::boolean, false), s.reason_key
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

-- As 0196, the two columns more.
CREATE FUNCTION event_submissions(target_event uuid, wanted text, cursor_id bigint, page integer)
  RETURNS TABLE (id bigint, quest_id uuid, quest_title_ar text, quest_title_en text, enrollment_id uuid, username text,
                 avatar text, body text, points integer, status text, auto boolean, marked boolean, reason text,
                 reason_system boolean, created_at timestamptz, reviewed_at timestamptz, seen_at timestamptz, kind text,
                 photo_key text, photo_gone boolean, on_screen boolean, resubmit boolean, reason_key text)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev event := award_event_of(target_event);
BEGIN
  RETURN QUERY SELECT * FROM queue_rows(ev.id, wanted, cursor_id, page, NULL);
END $$;
REVOKE ALL ON FUNCTION event_submissions(uuid, text, bigint, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION event_submissions(uuid, text, bigint, integer) TO questify_app;

-- As 0196, the two columns more.
CREATE FUNCTION operator_submissions(target_event uuid, cursor_id bigint, page integer)
  RETURNS TABLE (id bigint, quest_id uuid, quest_title_ar text, quest_title_en text, enrollment_id uuid, username text,
                 avatar text, body text, points integer, status text, auto boolean, marked boolean, reason text,
                 reason_system boolean, created_at timestamptz, reviewed_at timestamptz, seen_at timestamptz, kind text,
                 photo_key text, photo_gone boolean, on_screen boolean, resubmit boolean, reason_key text)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  me uuid := review_operator(target_event);
BEGIN
  RETURN QUERY SELECT * FROM queue_rows(target_event, 'pending', cursor_id, page, me);
END $$;
REVOKE ALL ON FUNCTION operator_submissions(uuid, bigint, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION operator_submissions(uuid, bigint, integer) TO questify_app;

-- ================================================================ the player's own
-- As 0195 with `reason_key`.
DROP FUNCTION own_submissions(uuid);
CREATE FUNCTION own_submissions(target_event uuid)
  RETURNS TABLE (id bigint, quest_id uuid, status text, points integer, body text, reason text, reason_system boolean,
                 resubmit boolean, created_at timestamptz, reviewed_at timestamptz, kind text, photo_gone boolean,
                 on_screen boolean, reason_key text)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  RETURN QUERY
  SELECT s.id, s.quest_id, s.status,
         coalesce((SELECT l.score_delta::integer FROM ledger_entry l WHERE l.completion_id = s.completion_id
                     AND l.kind = 'quest'),
                  s.points * coalesce((quest_boost(q, n, s.created_at)).multiplier, 1)),
         s.body, s.reason, s.reason_system,
         coalesce((q.type_config ->> 'resubmit')::boolean, false), s.created_at, s.reviewed_at, s.kind,
         s.photo_gone_at IS NOT NULL, s.on_screen, s.reason_key
  FROM enrollment n
  JOIN player p ON p.id = n.player_id AND p.status = 'active'
  JOIN submission s ON s.enrollment_id = n.id
  JOIN quest q ON q.id = s.quest_id
  WHERE n.event_id = target_event AND n.player_id = app_player_id()
  ORDER BY s.id DESC
  LIMIT 200;
END $$;
REVOKE ALL ON FUNCTION own_submissions(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION own_submissions(uuid) TO questify_app;

-- ================================================================ the review
DROP FUNCTION staff_review_submission(uuid, bigint, text, text, text, uuid);
DROP FUNCTION operator_review_submission(uuid, bigint, text, text, text);
DROP FUNCTION review_core(event, bigint, text, text, text, uuid, uuid, uuid);

-- As 0098 with `reason_key`, the usual reason a rejection's text stands for (null for free text); an approval has none.
CREATE FUNCTION review_core(ev event, target bigint, decision text, reason text, request_key text, operator uuid,
                            staff uuid, request uuid, reason_key text DEFAULT NULL)
  RETURNS TABLE (submission_id bigint, status text, points integer, replayed boolean, completion_id bigint,
                 player_id uuid)
  LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  earlier  submission%ROWTYPE;
  item     submission%ROWTYPE;
  enrolled enrollment%ROWTYPE;
  why      text;
  st       text;
  paid     bigint;
BEGIN
  IF request_key IS NULL OR length(request_key) NOT BETWEEN 1 AND 255 THEN
    RAISE EXCEPTION 'an idempotency key is required' USING ERRCODE = 'SK422';
  END IF;
  IF decision IS NULL OR decision NOT IN ('approve', 'reject') THEN
    RAISE EXCEPTION 'approve or reject' USING ERRCODE = 'SV422', DETAIL = 'decision';
  END IF;
  PERFORM ensure_rehearsal_wiped(ev.id);
  SELECT s.* INTO earlier FROM submission s
  WHERE s.event_id = ev.id AND s.review_key = request_key
    AND ((staff IS NOT NULL AND s.reviewed_by_staff = staff) OR (operator IS NOT NULL AND s.reviewed_by_operator = operator));
  IF FOUND THEN
    IF earlier.id <> target OR (decision = 'approve') <> (earlier.completion_id IS NOT NULL) THEN
      RAISE EXCEPTION 'this key was used for another review' USING ERRCODE = 'SK422';
    END IF;
    RETURN QUERY SELECT earlier.id, earlier.status, earlier.points, true, earlier.completion_id, n.player_id
                 FROM enrollment n WHERE n.id = earlier.enrollment_id;
    RETURN;
  END IF;

  PERFORM 1 FROM event e WHERE e.id = ev.id FOR KEY SHARE;
  SELECT s.* INTO item FROM submission s WHERE s.id = target AND s.event_id = ev.id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no such submission in this event' USING ERRCODE = 'SN404';
  END IF;
  IF operator IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM enrollment n WHERE n.id = item.enrollment_id AND n.player_id = operator) THEN
      RAISE EXCEPTION 'not your own submission' USING ERRCODE = 'SS403';
    END IF;
    IF NOT operator_reviews_quest(ev.id, operator, item.quest_id) THEN
      RAISE EXCEPTION 'outside this operator''s quests' USING ERRCODE = 'OS403';
    END IF;
  END IF;
  PERFORM pin_quest(item.quest_id);
  SELECT n.* INTO enrolled FROM enrollment n WHERE n.id = item.enrollment_id FOR NO KEY UPDATE;
  SELECT s.* INTO item FROM submission s WHERE s.id = target FOR UPDATE;
  IF item.status <> 'pending' THEN
    RAISE EXCEPTION 'already reviewed' USING ERRCODE = 'SR409', DETAIL = item.status;
  END IF;

  IF decision = 'reject' THEN
    why := clean_reason(reason);
    UPDATE submission s
    SET status = 'rejected', reason = why, reason_key = review_core.reason_key, reviewed_by_staff = staff,
        reviewed_by_operator = operator, review_key = request_key, reviewed_at = now(),
        seen_at = coalesce(s.seen_at, now())
    WHERE s.id = item.id;
  ELSE
    st := event_status_now(ev.status, ev.starts_at, ev.ends_at);
    IF enrolled.status <> 'active'
       OR NOT EXISTS (SELECT 1 FROM player p WHERE p.id = enrolled.player_id AND p.status = 'active')
       OR (CASE WHEN enrolled.joined_via = 'rehearsal' THEN st NOT IN ('draft', 'scheduled')
                ELSE st NOT IN ('live', 'ended') END) THEN
      RAISE EXCEPTION 'this submission can no longer be approved' USING ERRCODE = 'SE409';
    END IF;
    IF EXISTS (SELECT 1 FROM event_result x WHERE x.event_id = ev.id) THEN
      RAISE EXCEPTION 'the results are final' USING ERRCODE = 'RF409', DETAIL = 'results_final';
    END IF;
    paid := pay_submission(item, operator, staff);
    UPDATE submission s
    SET status = 'approved', completion_id = paid, reviewed_by_staff = staff, reviewed_by_operator = operator,
        review_key = request_key, reviewed_at = now(), seen_at = coalesce(s.seen_at, now())
    WHERE s.id = item.id;
    PERFORM mark_ranking_repair(ev.id);
  END IF;
  IF staff IS NOT NULL THEN
    INSERT INTO audit_log (actor_type, actor_id, organizer_id, event_id, action, target_type, target_id, after,
                           request_id)
    VALUES ('staff', staff, ev.organizer_id, ev.id,
            CASE WHEN decision = 'approve' THEN 'event.submission_approved' ELSE 'event.submission_rejected' END,
            'submission', item.id::text, jsonb_build_object('points', item.points), request);
  END IF;
  RETURN QUERY SELECT s.id, s.status, s.points, false, s.completion_id, enrolled.player_id
               FROM submission s WHERE s.id = item.id;
END $$;
REVOKE ALL ON FUNCTION review_core(event, bigint, text, text, text, uuid, uuid, uuid, text) FROM PUBLIC;

-- As 0040, the key passed on.
CREATE FUNCTION staff_review_submission(target_event uuid, target bigint, decision text, reason text, request_key text,
                                        request uuid, reason_key text DEFAULT NULL)
  RETURNS TABLE (submission_id bigint, status text, points integer, replayed boolean, completion_id bigint,
                 player_id uuid)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  RETURN QUERY SELECT * FROM review_core(award_event_of(target_event), target, decision, reason, request_key, NULL,
                                         app_staff_user_id(), request, reason_key);
END $$;
REVOKE ALL ON FUNCTION staff_review_submission(uuid, bigint, text, text, text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION staff_review_submission(uuid, bigint, text, text, text, uuid, text) TO questify_app;

-- As 0040, the key passed on.
CREATE FUNCTION operator_review_submission(target_event uuid, target bigint, decision text, reason text,
                                           request_key text, reason_key text DEFAULT NULL)
  RETURNS TABLE (submission_id bigint, status text, points integer, replayed boolean, completion_id bigint,
                 player_id uuid)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  me uuid := review_operator(target_event);
  ev event;
BEGIN
  SELECT * INTO ev FROM event e WHERE e.id = target_event;
  RETURN QUERY SELECT * FROM review_core(ev, target, decision, reason, request_key, me, NULL, NULL, reason_key);
END $$;
REVOKE ALL ON FUNCTION operator_review_submission(uuid, bigint, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION operator_review_submission(uuid, bigint, text, text, text, text) TO questify_app;
