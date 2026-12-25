-- Two wishes of the organizer's pages (order server-extras, points L and M): the winners of an event in which no place
-- has a prize are revealed without a last day to collect, and the team's list of players begins with whoever joined
-- last. One check of `event_result` is wider than before; no column, index, trigger, policy or table grant changes.
SET LOCAL lock_timeout = '10s';

-- ================================================================ the reveal
-- Every reveal had a last day to collect; now only one with something to collect has it.
ALTER TABLE event_result
  DROP CONSTRAINT event_result_check,
  ADD CONSTRAINT event_result_claim_check CHECK (claim_until IS NULL OR revealed_at IS NOT NULL);

-- As 0034, but without a prize at any place nothing waits at the desk: `claim_until` is not asked for and stays NULL,
-- and the desk's hours stop nothing. With one the deadline is needed and judged as before.
CREATE OR REPLACE FUNCTION reveal_results(target_event uuid, claim_until timestamptz, request uuid) RETURNS text
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev    event := award_event_of(target_event);
  res   event_result%ROWTYPE;
  place result_place%ROWTYPE;
  made  uuid;
  given integer := 0;
BEGIN
  IF NOT app_is_owner(ev.organizer_id) THEN
    RETURN 'not_owner';
  END IF;
  PERFORM ensure_rehearsal_wiped(ev.id);
  SELECT * INTO res FROM event_result x WHERE x.event_id = ev.id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'confirm the results first' USING ERRCODE = 'RF409', DETAIL = 'not_confirmed';
  END IF;
  IF res.revealed_at IS NOT NULL THEN
    RETURN 'replayed';
  END IF;
  IF event_status_now(ev.status, ev.starts_at, ev.ends_at) <> 'ended' THEN
    RAISE EXCEPTION 'the event is not in its ended state' USING ERRCODE = 'RF409', DETAIL = 'not_ended';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM result_place x
                 WHERE x.event_id = ev.id AND x.rank_prize_id IS NOT NULL AND ev.rank_prizes) THEN
    claim_until := NULL;
  ELSIF claim_until IS NULL OR claim_until < now() + interval '1 hour' OR claim_until > now() + interval '60 days' THEN
    RAISE EXCEPTION 'the deadline is 1 hour to 60 days away' USING ERRCODE = 'RF409', DETAIL = 'bad_deadline';
  ELSIF ev.desk_hours IS NOT NULL AND NOT (ev.desk_hours && tstzmultirange(tstzrange(now(), claim_until))) THEN
    RAISE EXCEPTION 'the desk is not open before the deadline' USING ERRCODE = 'RF409',
      DETAIL = 'desk_closed_until_deadline';
  END IF;

  FOR place IN
    SELECT x.* FROM result_place x
    WHERE x.event_id = ev.id AND x.rank_prize_id IS NOT NULL AND x.redemption_id IS NULL AND ev.rank_prizes
    ORDER BY x.rank
  LOOP
    PERFORM 1 FROM enrollment n WHERE n.id = place.enrollment_id FOR NO KEY UPDATE;
    made := gen_random_uuid();
    INSERT INTO redemption (id, organizer_id, event_id, enrollment_id, rank_prize_id, price, idempotency_key,
                            reserved_until)
    VALUES (made, ev.organizer_id, ev.id, place.enrollment_id, place.rank_prize_id, 0, 'rank prize ' || made::text,
            claim_until);
    UPDATE result_place x SET redemption_id = made WHERE x.event_id = ev.id AND x.rank = place.rank;
    given := given + 1;
  END LOOP;

  UPDATE event_result x
  SET revealed_at = now(), revealed_by = app_staff_user_id(), claim_until = reveal_results.claim_until
  WHERE x.event_id = ev.id;
  INSERT INTO audit_log (actor_type, actor_id, organizer_id, event_id, action, target_type, target_id, after,
                         request_id)
  VALUES ('staff', app_staff_user_id(), ev.organizer_id, ev.id, 'event.results_revealed', 'event', ev.id::text,
          jsonb_build_object('prizes', given, 'claimUntil', claim_until), request);
  RETURN 'revealed';
END $$;
REVOKE ALL ON FUNCTION reveal_results(uuid, timestamptz, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION reveal_results(uuid, timestamptz, uuid) TO questify_app;

-- ================================================================ the players' list
-- As 0246, newest first: who joined last stands at the top, and a page goes on with whoever joined before its last one.
-- `enrollment_event_joined_idx` read backwards gives this order.
CREATE OR REPLACE FUNCTION event_players(target uuid, after_id uuid, page integer, prefix text,
                                         standing text DEFAULT NULL, one uuid DEFAULT NULL)
  RETURNS TABLE (enrollment_id uuid, username text, avatar text, status text, score bigint, joined_at timestamptz,
                 open_flag bigint, redeem_paused boolean, rehearsal boolean)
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
  SELECT n.id, p.username, p.avatar, n.status, n.score, n.joined_at,
         (SELECT min(f.id) FROM flag f WHERE f.enrollment_id = n.id AND f.status = 'open'),
         n.redeem_paused_at IS NOT NULL,
         n.joined_via IS NOT DISTINCT FROM 'rehearsal'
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
