-- The player's own answers that hold a quest (plan docs/plans/2026-12-24-player-server.md section 5; ADR-845 point 1,
-- FR-410): one that waits for review, for the quest list's `waiting` and the first lines of the history, or one refused with
-- no second try (`submit_quest` answers QD409 `closed`). A quest held by either is never the next one. Only for the caller's
-- own active seat with an active account; nothing is written or locked.
--
-- One row for each quest at most, so no list is cut short: the answer in review (`submission_one_pending` allows one), else
-- the last refusal. `points` is what the answer pays when it is approved, by the formula of `own_pending_points` (0055), so
-- the answers in review add up to Home's waiting number.
CREATE FUNCTION own_held_answers(target_event uuid)
  RETURNS TABLE (submission_id bigint, quest_id uuid, title_ar text, title_en text, sent_at timestamptz, points bigint,
                 waiting boolean)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  WITH held AS (
    SELECT DISTINCT ON (s.quest_id) s.id, s.quest_id, s.created_at, s.points, s.status = 'pending' AS waiting, n AS enrolled
    FROM enrollment n
    JOIN player p ON p.id = n.player_id AND p.status = 'active'
    JOIN submission s ON s.enrollment_id = n.id
    WHERE n.event_id = target_event AND n.player_id = app_player_id() AND n.status = 'active'
      AND (s.status = 'pending' OR (s.status = 'rejected' AND NOT s.reason_system))
    ORDER BY s.quest_id, s.status = 'pending' DESC, s.id DESC)
  SELECT h.id, h.quest_id, q.title_ar, q.title_en, h.created_at,
         h.points::bigint * coalesce((quest_boost(q, h.enrolled, h.created_at)).multiplier, 1), h.waiting
  FROM held h JOIN quest q ON q.id = h.quest_id
  WHERE h.waiting OR NOT coalesce((q.type_config ->> 'resubmit')::boolean, false)
  ORDER BY h.waiting DESC, h.id DESC;
END $$;
REVOKE ALL ON FUNCTION own_held_answers(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION own_held_answers(uuid) TO questify_app;
