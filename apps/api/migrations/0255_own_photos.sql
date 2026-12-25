-- A player's own answers show the photo they sent (order server-last, point V). own_submissions gives the photo's key to
-- the player who sent it, as event_submissions gives it to the team: the API signs it for five minutes, with the small
-- copy beside it (apps/api/src/storage/small.ts), and no key reaches an answer. A photo that is gone has no key, and
-- neither has one Questify holds back: what no player sees any more is not handed out to its sender either. One column
-- at the end is new; the API of the release before does not read it. No table, index, trigger, policy or table grant
-- changes.
SET LOCAL lock_timeout = '10s';

-- Last body: 0247. New: photo_key.
DROP FUNCTION own_submissions(uuid);
CREATE FUNCTION own_submissions(target_event uuid)
RETURNS TABLE (id bigint, quest_id uuid, status text, points integer, body text, reason text, reason_system boolean,
               resubmit boolean, created_at timestamptz, reviewed_at timestamptz, kind text, photo_gone boolean,
               on_screen boolean, reason_key text, photo_key text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  RETURN QUERY
  SELECT s.id, s.quest_id, s.status,
         coalesce((SELECT l.score_delta::integer FROM ledger_entry l WHERE l.completion_id = s.completion_id
                     AND l.kind = 'quest'),
                  s.points * coalesce((quest_boost(q, n, s.created_at)).multiplier, 1)),
         s.body, s.reason, s.reason_system,
         coalesce((q.type_config ->> 'resubmit')::boolean, false), s.created_at, s.reviewed_at, s.kind,
         s.photo_gone_at IS NOT NULL, s.on_screen, s.reason_key, m.key
  FROM enrollment n
  JOIN player p ON p.id = n.player_id AND p.status = 'active'
  JOIN submission s ON s.enrollment_id = n.id
  JOIN quest q ON q.id = s.quest_id
  LEFT JOIN media_object m ON m.id = s.photo AND m.event_id = s.event_id AND NOT content_held('media', s.photo)
  WHERE n.event_id = target_event AND n.player_id = app_player_id()
  ORDER BY s.id DESC
  LIMIT 200;
END $$;
REVOKE ALL ON FUNCTION own_submissions(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION own_submissions(uuid) TO questify_app;
