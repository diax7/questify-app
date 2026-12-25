-- A mini-game round played in time counts when its result arrives after the end (Q-180, FR-1809; ADR-849).
--
-- Before, a result was checked like a new start. Once the event had ended, or the quest had closed or was paused, it
-- was refused, and the sweep closed the round without its points. A quiz in the same place is paid.
--
-- Now a result inside its window (the round's time limit plus ten minutes) counts when the play ended before the
-- event's end and the quest's own close, as long as a quiz left open would still be paid. A quest that waits for a
-- community goal stays shut (ADR-228), and every other refusal stays as it was.
--
-- An API started before this file keeps working: the arguments and the answers are the same.

-- Whether a round's result counts though its quest may be closed to a new start: the last input came before the event's
-- end and the quest's close, counted from the server's moment of issue, and what finish_quiz asks of a quiz holds
-- (game_payable: account and membership active, no operator kept from playing, results not final; the quest not
-- deleted). A pause, a hidden quest or a changed category since the issue takes nothing away; the lock of a community
-- goal does, until the goal is reached. Internal.
CREATE FUNCTION game_played_in_time(played game_round, last_input_ms integer, ev event, enrolled enrollment,
                                    quest_row quest) RETURNS boolean
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
DECLARE
  play_ended timestamptz := played.issued_at + last_input_ms * interval '1 millisecond';
BEGIN
  RETURN coalesce(play_ended <= least(ev.ends_at, quest_row.closes_at), true)
     AND quest_row.deleted_at IS NULL AND quest_community_lock(quest_row) IS NULL AND game_payable(enrolled);
END $$;
REVOKE ALL ON FUNCTION game_played_in_time(game_round, integer, event, enrollment, quest) FROM PUBLIC;

-- Restated from 0098: the event's lock, the check above before the open check, and the first bonus only during play.
CREATE OR REPLACE FUNCTION finish_game_round(target bigint, result_key text, given_verdict text, given_result jsonb,
                                             given_reason text, given_unlikely boolean, last_input_ms integer)
  RETURNS TABLE (verdict text, completion_id bigint, points bigint, score bigint, balance bigint,
                 attempts_left integer, replayed boolean, result jsonb, reason text)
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
