-- The sweeps of quizzes and mini-game rounds left open (ADR-849, finish program J1: BE-5, BE-12, Q-157).
--
-- Before, one call finished one due quiz. Each call read every open quiz on the platform to find it: 2.3 s with 10,000
-- open and 15 s with 50,000, and the API ends a statement at 5 s. And any error while paying, a lock held for two
-- seconds among them, voided the quiz with its points for good; so did a quiz coming due while its event was suspended.
-- A round lost its category's bonus the same way.
--
-- Now a run lists what is due once and settles each in its own transaction. Only an error about the quiz or round
-- itself ends it without pay; any other rolls back whole and the next run tries again. What belongs to a suspended event
-- waits for the lift.
--
-- An API started before this file keeps working: finish_one_due_quiz() and close_one_due_round() stay, over the new
-- functions.

DO $$
BEGIN
  IF NOT (SELECT r.rolsuper OR r.rolbypassrls FROM pg_roles r WHERE r.rolname = current_user) THEN
    RAISE EXCEPTION 'the migration owner cannot read quiz_attempt (row-level security is forced): grant it BYPASSRLS';
  END IF;
END $$;

-- ================================================================ the clock of an open quiz
-- When the last question's time and grace run out: null until it is served, and for a quiz with no timer. Written with
-- that question, whoever serves it, so it always says what quiz_overdue says of it.
ALTER TABLE quiz_attempt ADD COLUMN due_at timestamptz;
CREATE FUNCTION quiz_clock() RETURNS trigger
  LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE quiz_attempt a SET due_at = NEW.served_at + make_interval(secs => a.timer_seconds) + quiz_grace()
  WHERE a.id = NEW.attempt_id AND a.question_count = NEW.position AND a.timer_seconds IS NOT NULL;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION quiz_clock() FROM PUBLIC;
CREATE TRIGGER quiz_answer_clock AFTER INSERT OR UPDATE OF served_at ON quiz_answer
  FOR EACH ROW EXECUTE FUNCTION quiz_clock();

-- ================================================================ what the old sweeps lost to a passing error
-- The sweep named each quiz it voided over an error, with the error's code, in the audit log; a player's leaving or a
-- closed event voids without such an entry. Those whose error was not about the quiz itself are opened again: the
-- next run pays them once (their completion's key is still the quiz's own), or voids them if they cannot be paid today.
-- Not where the team may have made it good by hand since: an award of the quest is a completion of it, and points given
-- as an amount say nothing about their reason. Those stay closed for a person to decide (RUNBOOK).
UPDATE quiz_attempt a SET status = 'open', swept = false, finished_at = NULL
WHERE a.status = 'void' AND EXISTS (
    SELECT 1 FROM audit_log l
    WHERE l.action = 'event.quiz_voided' AND l.target_type = 'quiz_attempt' AND l.target_id = a.id::text
      AND left(l.after ->> 'error', 2) NOT IN ('22', '23', 'P0'))
  AND NOT EXISTS (SELECT 1 FROM quest_completion c
                  WHERE c.enrollment_id = a.enrollment_id AND c.quest_id = a.quest_id)
  AND NOT EXISTS (SELECT 1 FROM ledger_entry g
                  WHERE g.enrollment_id = a.enrollment_id AND g.kind = 'award' AND g.created_at >= a.finished_at);

UPDATE quiz_attempt a SET due_at = s.served_at + make_interval(secs => a.timer_seconds) + quiz_grace()
FROM quiz_answer s
WHERE a.status = 'open' AND a.timer_seconds IS NOT NULL AND s.attempt_id = a.id AND s.position = a.question_count;

-- One round for each member and quest is enough to look at its category's bonus again, and only one may be open. Not
-- after points given by hand, as above.
UPDATE game_round r SET status = 'open', finished_at = NULL
FROM (SELECT max(x.id) AS id, min(x.finished_at) AS since
      FROM game_round x
      JOIN audit_log l ON l.action = 'event.game_round_closed' AND l.target_type = 'game_round'
                      AND l.target_id = x.id::text AND left(l.after ->> 'error', 2) NOT IN ('22', '23', 'P0')
      WHERE x.status = 'expired'
      GROUP BY x.enrollment_id, x.quest_id) lost
WHERE r.id = lost.id
  AND NOT EXISTS (SELECT 1 FROM game_round o
                  WHERE o.enrollment_id = r.enrollment_id AND o.quest_id = r.quest_id AND o.status = 'open')
  AND NOT EXISTS (SELECT 1 FROM ledger_entry g
                  WHERE g.enrollment_id = r.enrollment_id AND g.kind = 'award' AND g.created_at >= lost.since);

-- ================================================================ quizzes
-- As 0041, on the attempt's own clock: due when its last question's time ran out, its player can no longer play
-- (play_phase null), or the quest closed. Internal.
CREATE OR REPLACE FUNCTION quiz_due(attempt quiz_attempt) RETURNS boolean
  LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
  SELECT attempt.status = 'open' AND (
    coalesce(attempt.due_at < now(), false)
    OR (SELECT play_phase(e, n) FROM event e, enrollment n
        WHERE e.id = attempt.event_id AND n.id = attempt.enrollment_id) IS NULL
    OR EXISTS (SELECT 1 FROM quest q WHERE q.id = attempt.quest_id AND q.closes_at <= now()))
$$;

-- The open quizzes quiz_due says yes to, at most `batch`, except a suspended event's: those wait for the lift. One
-- query over the open set, so play_phase and event_suspended are written out. Those whose own time ran out come first.
-- Ordered by due_at and never by id alone: with a limit that would walk every quiz ever finished. For the lifecycle
-- tick; no row for any other caller.
CREATE FUNCTION due_quizzes(batch integer) RETURNS SETOF bigint
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT ranking_system() THEN
    RETURN;
  END IF;
  RETURN QUERY
    SELECT a.id
    FROM quiz_attempt a
    JOIN event e ON e.id = a.event_id
    JOIN organizer o ON o.id = e.organizer_id
    JOIN quest q ON q.id = a.quest_id
    JOIN enrollment n ON n.id = a.enrollment_id
    WHERE a.status = 'open' AND e.suspended_at IS NULL AND o.status <> 'paused'
      AND (a.due_at < now() OR q.closes_at <= now()
           OR CASE WHEN n.joined_via = 'rehearsal'
                   THEN event_status_now(e.status, e.starts_at, e.ends_at) NOT IN ('draft', 'scheduled')
                   ELSE event_status_now(e.status, e.starts_at, e.ends_at) <> 'live' END)
    ORDER BY a.due_at, a.id
    LIMIT batch;
END $$;
REVOKE ALL ON FUNCTION due_quizzes(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION due_quizzes(integer) TO questify_app;

-- Finishes one due quiz as the system, under the event, the quest's pin, the enrollment, then the attempt (the order
-- confirm_results takes them in). Its completion is marked swept, so it raises no burst flag, and the ranking is marked
-- for repair. A quiz that cannot be paid as it stands (bad data, a broken rule: classes 22, 23 and P0) is voided with an
-- audit entry that holds the error's code. Any other error leaves the quiz open and goes to the caller. Answers `paid`,
-- `finished` or `void`, or null when there was nothing to do.
CREATE FUNCTION finish_due_quiz(target bigint) RETURNS text
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  due     quiz_attempt%ROWTYPE;
  outcome text;
BEGIN
  IF NOT ranking_system() THEN
    RETURN NULL;
  END IF;
  SELECT * INTO due FROM quiz_attempt a WHERE a.id = target;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  PERFORM ensure_rehearsal_wiped(due.event_id);
  PERFORM 1 FROM event e WHERE e.id = due.event_id FOR KEY SHARE;
  PERFORM pin_quest(due.quest_id);
  PERFORM 1 FROM enrollment n WHERE n.id = due.enrollment_id FOR NO KEY UPDATE;
  SELECT * INTO due FROM quiz_attempt a WHERE a.id = target FOR UPDATE;
  IF NOT FOUND OR NOT quiz_due(due) OR event_suspended(due.event_id) THEN
    RETURN NULL;
  END IF;
  BEGIN
    UPDATE quiz_attempt a SET swept = true WHERE a.id = due.id RETURNING * INTO due;
    outcome := finish_quiz(due);
    IF outcome = 'paid' THEN
      PERFORM mark_ranking_repair(due.event_id);
    END IF;
  EXCEPTION WHEN OTHERS THEN
    IF left(SQLSTATE, 2) NOT IN ('22', '23', 'P0') THEN
      RAISE;
    END IF;
    UPDATE quiz_attempt a SET status = 'void', swept = true, finished_at = now() WHERE a.id = due.id;
    INSERT INTO audit_log (actor_type, organizer_id, event_id, action, target_type, target_id, after)
    VALUES ('system', due.organizer_id, due.event_id, 'event.quiz_voided', 'quiz_attempt', due.id::text,
            jsonb_build_object('error', SQLSTATE));
    outcome := 'void';
  END;
  RETURN outcome;
END $$;
REVOKE ALL ON FUNCTION finish_due_quiz(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION finish_due_quiz(bigint) TO questify_app;

-- For an API started before this file: finishes the first quiz of the list that is still due.
CREATE OR REPLACE FUNCTION finish_one_due_quiz() RETURNS text
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  target  bigint;
  outcome text;
BEGIN
  FOR target IN SELECT d FROM due_quizzes(50) AS d LOOP
    outcome := finish_due_quiz(target);
    EXIT WHEN outcome IS NOT NULL;
  END LOOP;
  RETURN outcome;
END $$;

-- ================================================================ rounds
-- The open rounds past their window, at most `batch`, except a suspended event's. For the lifecycle tick; no row for any
-- other caller.
CREATE FUNCTION due_rounds(batch integer) RETURNS SETOF bigint
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT ranking_system() THEN
    RETURN;
  END IF;
  RETURN QUERY
    SELECT r.id
    FROM game_round r
    JOIN event e ON e.id = r.event_id
    JOIN organizer o ON o.id = e.organizer_id
    WHERE r.status = 'open' AND r.deadline_at <= now() AND e.suspended_at IS NULL AND o.status <> 'paused'
    ORDER BY r.deadline_at, r.id
    LIMIT batch;
END $$;
REVOKE ALL ON FUNCTION due_rounds(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION due_rounds(integer) TO questify_app;

-- Closes one round past its window (`expired`) as the system, under the event, the enrollment, then the round. When that
-- was the member's last attempt the quest is done, and its category's bonus may pay. A bonus that cannot be paid as it
-- stands (classes 22, 23 and P0) leaves an audit entry with the error's code and the round closed; any other error
-- leaves the round open and goes to the caller. Answers `expired`, or null when there was nothing to do.
CREATE FUNCTION close_due_round(target bigint) RETURNS text
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  due       game_round%ROWTYPE;
  enrolled  enrollment%ROWTYPE;
  quest_row quest%ROWTYPE;
BEGIN
  IF NOT ranking_system() THEN
    RETURN NULL;
  END IF;
  SELECT * INTO due FROM game_round r WHERE r.id = target;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  PERFORM ensure_rehearsal_wiped(due.event_id);
  PERFORM 1 FROM event e WHERE e.id = due.event_id FOR KEY SHARE;
  SELECT * INTO enrolled FROM enrollment n WHERE n.id = due.enrollment_id FOR NO KEY UPDATE;
  SELECT * INTO due FROM game_round r WHERE r.id = target FOR UPDATE;
  IF NOT FOUND OR due.status <> 'open' OR due.deadline_at > now() OR event_suspended(due.event_id) THEN
    RETURN NULL;
  END IF;
  UPDATE game_round r SET status = 'expired', finished_at = now() WHERE r.id = due.id;
  BEGIN
    SELECT * INTO quest_row FROM quest q WHERE q.id = due.quest_id;
    PERFORM game_last_attempt(enrolled, quest_row);
  EXCEPTION WHEN OTHERS THEN
    IF left(SQLSTATE, 2) NOT IN ('22', '23', 'P0') THEN
      RAISE;
    END IF;
    INSERT INTO audit_log (actor_type, organizer_id, event_id, action, target_type, target_id, after)
    VALUES ('system', due.organizer_id, due.event_id, 'event.game_round_closed', 'game_round', due.id::text,
            jsonb_build_object('error', SQLSTATE));
  END;
  RETURN 'expired';
END $$;
REVOKE ALL ON FUNCTION close_due_round(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION close_due_round(bigint) TO questify_app;

-- For an API started before this file: closes the first round of the list that is still due.
CREATE OR REPLACE FUNCTION close_one_due_round() RETURNS text
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  target  bigint;
  outcome text;
BEGIN
  FOR target IN SELECT d FROM due_rounds(50) AS d LOOP
    outcome := close_due_round(target);
    EXIT WHEN outcome IS NOT NULL;
  END LOOP;
  RETURN outcome;
END $$;
