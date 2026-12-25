-- What is due is settled one by one, and one that fails holds up no other (ADR-849; finish program area J1).
--
-- Two timed jobs asked the database for the oldest thing due on the whole platform and stopped at the first error. A
-- reservation that could not be returned, or an event whose community rewards could not be paid, was therefore the
-- first again on the next run, and every other organizer's waited behind it. Now a run lists what is due and settles
-- each by itself, as the sweeps of quizzes and rounds do since 0204.
--
-- Three more things in the community job. Its list of goals to count took the 200 that started first, those of
-- suspended events among them, so with more than 200 running the newest were never counted. Each batch of 500 rewards
-- asked for every waiting player whether the event is suspended, which was half of its cost with 20,000 waiting. And
-- its health counted what waits for a suspended event as late, so the alert stayed on as long as the suspension.
--
-- An API started before this file keeps working: expire_one_reservation() stays, over the new functions, and the
-- community functions keep their signatures and answers.

-- ================================================================ reservations
-- The reservations whose pickup time passed, the longest waiting first, at most `batch`. One being handed over just now
-- (collect_until, offer_until) waits for that. For the lifecycle tick; no row for any other caller.
CREATE FUNCTION due_reservations(batch integer) RETURNS SETOF uuid
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT ranking_system() THEN
    RETURN;
  END IF;
  RETURN QUERY
    SELECT d.id FROM redemption d
    WHERE d.status = 'reserved' AND d.reserved_until <= now()
      AND coalesce(d.collect_until, '-infinity') <= now() AND coalesce(d.offer_until, '-infinity') <= now()
    ORDER BY d.reserved_until, d.id
    LIMIT batch;
END $$;
REVOKE ALL ON FUNCTION due_reservations(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION due_reservations(integer) TO questify_app;

-- Returns one of them as the system: the unit to the stock, the points to the player. end_reservation looks again
-- under its locks whether it is still due. Answers `expired`, or null when there was nothing to do. After an error the
-- reservation is as it was.
CREATE FUNCTION expire_reservation(target uuid) RETURNS text
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT ranking_system() THEN
    RETURN NULL;
  END IF;
  IF end_reservation(target, 'expired', 'timeout', 'system', NULL) THEN
    RETURN 'expired';
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION expire_reservation(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION expire_reservation(uuid) TO questify_app;

-- For an API older than this file: the oldest due one, `skipped` when somebody else ended it first.
CREATE OR REPLACE FUNCTION expire_one_reservation() RETURNS text
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  due uuid;
BEGIN
  SELECT d INTO due FROM due_reservations(1) d;
  IF due IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN coalesce(expire_reservation(due), 'skipped');
END $$;

-- ================================================================ community goals and rewards
-- As 0053, without the goals of suspended events, and the one whose count waited longest first instead of the one that
-- started first: however many run, each has its turn.
CREATE OR REPLACE FUNCTION community_tick_goals() RETURNS SETOF uuid
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM community_system_only();
  RETURN QUERY
    SELECT g.id
    FROM community_goal g
    JOIN event e ON e.id = g.event_id
    JOIN organizer o ON o.id = e.organizer_id
    WHERE g.final_at IS NULL AND e.suspended_at IS NULL AND o.status <> 'paused'
      AND (g.starts_at <= now() OR community_close_at(g.ends_at, e.ends_at) <= now())
    ORDER BY coalesce(g.settled_until, g.starts_at), g.id
    LIMIT 200;
END $$;

-- The events with community rewards to pay, the longest waiting first, at most `batch`. What a suspended event owes
-- waits for the lift. For the community tick, which then pays each event's by itself (pay_community_batch).
CREATE FUNCTION community_due_events(batch integer) RETURNS SETOF uuid
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM community_system_only();
  RETURN QUERY
    SELECT p.event_id
    FROM community_payout p
    JOIN event e ON e.id = p.event_id
    JOIN organizer o ON o.id = e.organizer_id
    WHERE p.status = 'due' AND e.suspended_at IS NULL AND o.status <> 'paused'
    GROUP BY p.event_id
    ORDER BY min(p.created_at), p.event_id
    LIMIT batch;
END $$;
REVOKE ALL ON FUNCTION community_due_events(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION community_due_events(integer) TO questify_app;

-- As 0114. Only the first query changed: whether the event is suspended is joined, not asked for every waiting row.
CREATE OR REPLACE FUNCTION pay_community_batch(size integer, only_event uuid)
  RETURNS TABLE (step_id uuid, paid integer, skipped integer)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  picked     community_payout%ROWTYPE;
  ev         event%ROWTYPE;
  amount     integer;
  ids        uuid[];
  balance_on boolean;
  final      boolean;
  n_paid     integer;
  n_skipped  integer;
BEGIN
  PERFORM community_system_only();
  IF only_event IS NOT NULL THEN
    PERFORM ensure_rehearsal_wiped(only_event);
  END IF;
  SELECT p.* INTO picked FROM community_payout p
  JOIN event e ON e.id = p.event_id
  JOIN organizer o ON o.id = e.organizer_id
  WHERE p.status = 'due' AND (only_event IS NULL OR p.event_id = only_event)
    AND e.suspended_at IS NULL AND o.status <> 'paused'
  ORDER BY p.created_at, p.step_id LIMIT 1;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  IF only_event IS NULL THEN
    PERFORM ensure_rehearsal_wiped(picked.event_id);
  END IF;
  SELECT e.* INTO ev FROM event e WHERE e.id = picked.event_id FOR KEY SHARE;
  ids := ARRAY(
    WITH taken AS (
      SELECT p.enrollment_id FROM community_payout p
      WHERE p.step_id = picked.step_id AND p.status = 'due'
      ORDER BY p.enrollment_id LIMIT least(greatest(coalesce(size, 500), 1), 1000)
      FOR UPDATE SKIP LOCKED
    )
    SELECT taken.enrollment_id FROM taken ORDER BY taken.enrollment_id);
  IF cardinality(ids) = 0 THEN
    RETURN;
  END IF;
  PERFORM 1 FROM enrollment n WHERE n.id = ANY (ids) ORDER BY n.id FOR NO KEY UPDATE;
  SELECT s.points INTO amount FROM community_step s WHERE s.id = picked.step_id;
  final := EXISTS (SELECT 1 FROM event_result x WHERE x.event_id = ev.id);
  balance_on := shop_state(ev.status, ev.starts_at, ev.ends_at, ev.shop_days_after) <> 'closed';

  WITH verdict AS (
    SELECT n.id,
           CASE WHEN final THEN 'results_final'
                WHEN n.status <> 'active' OR pl.status <> 'active' THEN 'inactive'
                WHEN EXISTS (SELECT 1 FROM staff_assignment sa
                             WHERE sa.event_id = n.event_id AND sa.player_id = n.player_id AND NOT sa.can_play)
                  THEN 'no_play' END AS why
    FROM enrollment n JOIN player pl ON pl.id = n.player_id
    WHERE n.id = ANY (ids)
  ), made AS (
    INSERT INTO ledger_entry (organizer_id, event_id, enrollment_id, kind, score_delta, balance_delta, actor,
                              community_step_id)
    SELECT ev.organizer_id, ev.id, v.id, 'community', amount, CASE WHEN balance_on THEN amount ELSE 0 END, 'system',
           picked.step_id
    FROM verdict v WHERE v.why IS NULL ORDER BY v.id
    RETURNING id, enrollment_id
  ), paid_rows AS (
    UPDATE community_payout p SET status = 'paid', entry_id = m.id, done_at = now()
    FROM made m WHERE p.step_id = picked.step_id AND p.enrollment_id = m.enrollment_id
    RETURNING 1
  ), skipped_rows AS (
    UPDATE community_payout p SET status = 'skipped', skip_reason = v.why, done_at = now()
    FROM verdict v WHERE v.why IS NOT NULL AND p.step_id = picked.step_id AND p.enrollment_id = v.id
    RETURNING 1
  )
  SELECT (SELECT count(*) FROM paid_rows), (SELECT count(*) FROM skipped_rows) INTO n_paid, n_skipped;
  IF n_paid > 0 THEN
    PERFORM mark_ranking_repair(ev.id);
  END IF;
  RETURN QUERY SELECT picked.step_id, n_paid, n_skipped;
END $$;

-- As 0053, without the goals and rewards of suspended events: they stand still on purpose until the lift (0114).
CREATE OR REPLACE FUNCTION community_health() RETURNS jsonb
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  behind      jsonb;
  stuck_steps bigint;
  stuck_rows  bigint;
  blocker     jsonb;
BEGIN
  PERFORM community_system_only();
  SELECT coalesce(jsonb_agg(g.id ORDER BY g.id), '[]'::jsonb) INTO behind
  FROM community_goal g
  JOIN event e ON e.id = g.event_id
  JOIN organizer o ON o.id = e.organizer_id
  WHERE g.final_at IS NULL AND g.settled_until < now() - interval '2 minutes'
    AND e.suspended_at IS NULL AND o.status <> 'paused';
  SELECT count(DISTINCT p.step_id), count(*) INTO stuck_steps, stuck_rows
  FROM community_payout p
  JOIN event e ON e.id = p.event_id
  JOIN organizer o ON o.id = e.organizer_id
  WHERE p.status = 'due' AND p.created_at < now() - interval '2 minutes'
    AND e.suspended_at IS NULL AND o.status <> 'paused';
  SELECT jsonb_build_object('pid', a.pid, 'app', a.application_name) INTO blocker
  FROM pg_stat_activity a
  WHERE a.datname = current_database() AND a.backend_type = 'client backend' AND a.pid <> pg_backend_pid()
    AND a.usename IN ('questify_app', current_user) AND a.xact_start IS NOT NULL
  ORDER BY a.xact_start LIMIT 1;
  RETURN jsonb_build_object('behind', behind, 'stuckSteps', stuck_steps, 'stuckRows', stuck_rows, 'blocker', blocker);
END $$;
