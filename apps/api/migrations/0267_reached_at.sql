-- When each place reached its points (FR-606): the moment of the entry that last moved the score, the same one that
-- orders equal points, so that the organizer's results can say who of two with the same points was first. Before the
-- results are confirmed it is the entry of today's score, afterwards the one that was frozen with the place.
SET LOCAL lock_timeout = '10s';

DROP FUNCTION results_places(uuid);
CREATE FUNCTION results_places(target_event uuid)
RETURNS TABLE(rank integer, enrollment_id uuid, username text, avatar text, score bigint, open_flags integer,
              flag_kinds text[], prize_id uuid, prize_kind text, prize_name_ar text, prize_name_en text,
              redemption_status text, frame text, reached_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev event := award_event_of(target_event);
BEGIN
  IF EXISTS (SELECT 1 FROM event_result x WHERE x.event_id = ev.id) THEN
    RETURN QUERY
    SELECT x.rank, x.enrollment_id, p.username, worn_avatar(p.id, p.avatar), x.score, x.open_flags,
           ARRAY(SELECT DISTINCT f.kind FROM flag f WHERE f.enrollment_id = x.enrollment_id AND f.status = 'open'
                 ORDER BY f.kind),
           k.id, k.kind, k.name_ar, k.name_en, d.status, worn_frame(p.id), l.created_at
    FROM result_place x
    JOIN enrollment n ON n.id = x.enrollment_id
    JOIN player p ON p.id = n.player_id
    LEFT JOIN ledger_entry l ON l.id = x.score_version
    LEFT JOIN rank_prize k ON k.id = x.rank_prize_id
    LEFT JOIN redemption d ON d.id = x.redemption_id
    WHERE x.event_id = ev.id
    ORDER BY x.rank;
    RETURN;
  END IF;
  RETURN QUERY
  SELECT c.rank, c.enrollment_id, p.username, worn_avatar(p.id, p.avatar), c.score,
         (SELECT count(*)::integer FROM flag f WHERE f.enrollment_id = c.enrollment_id AND f.status = 'open'),
         ARRAY(SELECT DISTINCT f.kind FROM flag f WHERE f.enrollment_id = c.enrollment_id AND f.status = 'open'
               ORDER BY f.kind),
         k.id, k.kind, k.name_ar, k.name_en, NULL::text, worn_frame(p.id), l.created_at
  FROM current_places(ev) c
  JOIN enrollment n ON n.id = c.enrollment_id
  JOIN player p ON p.id = n.player_id
  LEFT JOIN ledger_entry l ON l.id = c.score_version
  LEFT JOIN rank_prize k ON k.id = prize_for_rank(ev, c.rank)
  ORDER BY c.rank;
END $$;
REVOKE ALL ON FUNCTION results_places(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION results_places(uuid) TO questify_app;
