-- FR-208, FR-230. A listing may show a community-locked quiz even though member_quiz
-- must withhold its questions. Return the base maximum only, including a rate already
-- frozen for this player. Match member_event_quests' membership and visibility rules.
CREATE FUNCTION member_quiz_values(target_event uuid)
  RETURNS TABLE (quest_id uuid, maximum integer)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  RETURN QUERY
    SELECT q.id,
           coalesce(a.question_count, jsonb_array_length(q.type_config -> 'questions'))
             * coalesce(a.points_each, q.points)
    FROM enrollment n
    JOIN player p ON p.id = n.player_id AND p.status = 'active'
    JOIN quest q ON q.event_id = n.event_id AND q.type = 'quiz'
    JOIN category c ON c.event_id = n.event_id AND c.id = q.category_id
    LEFT JOIN quiz_attempt a ON a.enrollment_id = n.id AND a.quest_id = q.id
    WHERE n.event_id = target_event AND n.player_id = app_player_id() AND n.status = 'active'
      AND q.visible AND q.deleted_at IS NULL AND sees_category(n.id, c) AND flash_shown(q);
END $$;

REVOKE ALL ON FUNCTION member_quiz_values(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION member_quiz_values(uuid) TO questify_app;
