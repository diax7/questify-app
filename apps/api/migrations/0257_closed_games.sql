-- A game's answer says itself whether the quest is over for the player (order server-after-review, point 2).
--
-- A round counts as a try from the moment it starts. So an earlier result that arrived again while the last round was
-- still open came back with no tries left, and the API made `closed` of that, although the open round could still pass
-- and pay. Now `game_answer` says `closed`: the game was passed, or no try is left and no round is open, which is the
-- rule a stage is paid by after a last try (`game_spent`). What a round pays does not change.
--
-- The API of the release before goes on working: the new column stands last, and it reads the others by their names.
-- game_answer becomes plpgsql on the way (ADR-670). No table, index, trigger, policy or table grant changes.
SET LOCAL lock_timeout = '10s';

DROP FUNCTION finish_game_round(bigint, text, text, jsonb, text, boolean, integer);
DROP FUNCTION game_answer(game_round, boolean);

-- Last body: 0050. New: `closed`.
CREATE FUNCTION game_answer(played game_round, replay boolean)
  RETURNS TABLE (verdict text, completion_id bigint, points bigint, score bigint, balance bigint,
                 attempts_left integer, replayed boolean, result jsonb, reason text, closed boolean)
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  SELECT CASE WHEN played.status = 'passed' AND played.completion_id IS NULL THEN 'done' ELSE played.status END,
         played.completion_id, l.score_delta, n.score, n.balance,
         game_left(n.id, q), replay, played.result, played.reason, a.passed OR game_spent(n.id, q)
  FROM enrollment n
  JOIN quest q ON q.id = played.quest_id
  CROSS JOIN LATERAL game_attempts(n.id, q) a
  LEFT JOIN ledger_entry l ON l.completion_id = played.completion_id AND l.kind = 'quest'
  WHERE n.id = played.enrollment_id;
END $$;
REVOKE ALL ON FUNCTION game_answer(game_round, boolean) FROM PUBLIC;

-- Last body: 0205, word for word but for the column it hands on.
CREATE FUNCTION finish_game_round(target bigint, result_key text, given_verdict text, given_result jsonb,
                                  given_reason text, given_unlikely boolean, last_input_ms integer)
  RETURNS TABLE (verdict text, completion_id bigint, points bigint, score bigint, balance bigint,
                 attempts_left integer, replayed boolean, result jsonb, reason text, closed boolean)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  me        uuid := app_player_id();
  played    game_round%ROWTYPE;
  earlier   game_round%ROWTYPE;
  ev        event%ROWTYPE;
  enrolled  enrollment%ROWTYPE;
  quest_row quest%ROWTYPE;
  outcome   text := given_verdict;
  why       text := given_reason;
  paid      bigint;
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'no player in this request' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF finish_game_round.result_key IS NULL OR length(finish_game_round.result_key) NOT BETWEEN 1 AND 255 THEN
    RAISE EXCEPTION 'an idempotency key is required' USING ERRCODE = 'QK422';
  END IF;
  IF outcome IS NULL OR outcome NOT IN ('passed', 'short', 'refused') OR (outcome = 'refused') <> (why IS NOT NULL)
     OR last_input_ms IS NULL OR last_input_ms < 0 THEN
    RAISE EXCEPTION 'not a verdict' USING ERRCODE = '22023';
  END IF;
  SELECT r.* INTO played FROM game_round r
  JOIN enrollment n ON n.id = r.enrollment_id AND n.player_id = me WHERE r.id = target;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'round not found' USING ERRCODE = 'QC404';
  END IF;
  SELECT * INTO earlier FROM game_round r
  WHERE r.enrollment_id = played.enrollment_id AND r.result_key = finish_game_round.result_key;
  IF FOUND THEN
    IF earlier.id <> played.id THEN
      RAISE EXCEPTION 'this key was used for another round' USING ERRCODE = 'QK422';
    END IF;
    RETURN QUERY SELECT * FROM game_answer(earlier, true);
    RETURN;
  END IF;

  PERFORM ensure_rehearsal_wiped(played.event_id);
  -- The event first, as the sweep and confirm_results take it: a late result is paid before the places freeze, or not
  -- at all.
  SELECT * INTO ev FROM event e WHERE e.id = played.event_id FOR KEY SHARE;
  PERFORM pin_quest(played.quest_id);
  SELECT * INTO enrolled FROM enrollment n WHERE n.id = played.enrollment_id FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'round not found' USING ERRCODE = 'QC404';
  END IF;
  SELECT * INTO played FROM game_round r WHERE r.id = played.id FOR UPDATE;
  -- The rehearsal wipe deleted it while this waited on the locks.
  IF NOT FOUND THEN
    RAISE EXCEPTION 'round not found' USING ERRCODE = 'QC404';
  END IF;
  -- A duplicate that waited on the first result's locks answers it, never `finished`.
  IF played.result_key IS NOT DISTINCT FROM finish_game_round.result_key THEN
    RETURN QUERY SELECT * FROM game_answer(played, true);
    RETURN;
  END IF;
  IF played.status = 'expired' OR (played.status = 'open' AND played.deadline_at <= now()) THEN
    RAISE EXCEPTION 'round over' USING ERRCODE = 'QG409', DETAIL = 'expired';
  END IF;
  IF played.status <> 'open' THEN
    RAISE EXCEPTION 'round over' USING ERRCODE = 'QG409', DETAIL = 'finished';
  END IF;
  SELECT * INTO quest_row FROM quest q WHERE q.id = played.quest_id;
  IF NOT game_played_in_time(played, last_input_ms, ev, enrolled, quest_row) THEN
    PERFORM meet_may_play(enrolled, quest_row);
  END IF;

  IF last_input_ms > floor(extract(epoch FROM now() - played.issued_at) * 1000) + 3000 THEN
    outcome := 'refused';
    why := 'clock';
  END IF;
  IF outcome = 'passed' AND period_count(enrolled.id, quest_row) = 0 THEN
    paid := pay_completion(enrolled, quest_row.id, played.points, 'game', 'game:' || played.id, NULL, NULL,
                           played.device_id, played.issued_at);
  END IF;
  UPDATE game_round r
  SET status = outcome, finished_at = now(), result_key = finish_game_round.result_key,
      result = CASE WHEN outcome = 'refused' THEN NULL ELSE given_result END,
      reason = CASE WHEN outcome = 'refused' THEN why END,
      unlikely = outcome <> 'refused' AND coalesce(given_unlikely, false), completion_id = paid
  WHERE r.id = played.id
  RETURNING * INTO played;
  IF outcome = 'refused' THEN
    PERFORM raise_game_flag(played, why);
  ELSIF outcome = 'passed' AND played.unlikely THEN
    PERFORM raise_game_flag(played, 'unlikely');
  END IF;
  IF outcome <> 'passed' THEN
    PERFORM game_last_attempt(enrolled, quest_row);
  END IF;
  -- As a quiz the sweep pays: once play is over, nobody takes a first finisher's place any more.
  IF paid IS NOT NULL AND play_phase(ev, enrolled) IS NOT NULL THEN
    PERFORM pay_first_bonus(enrolled, quest_row.id, paid, 'game:' || played.id);
  END IF;
  RETURN QUERY SELECT * FROM game_answer(played, false);
END $$;
REVOKE ALL ON FUNCTION finish_game_round(bigint, text, text, jsonb, text, boolean, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION finish_game_round(bigint, text, text, jsonb, text, boolean, integer) TO questify_app;
