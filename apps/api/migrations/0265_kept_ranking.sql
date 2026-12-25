-- After the results the ranking is the one that was kept with them (FR-606, ADR-275): who is in it, every place, and
-- the points behind it as they stood when the results were confirmed. Somebody who leaves afterwards, or a purchase
-- that is given back, moves nobody beside a winners' page that stays. The top, the reader's own place and the one
-- directly before; no row before the results, where nobody had points, or for somebody who does not play the event.
SET LOCAL lock_timeout = '10s';

CREATE FUNCTION ranking_kept(target uuid, size integer)
RETURNS TABLE(place integer, enrollment_id uuid, username text, avatar text, equipment jsonb, level smallint,
              score bigint, total integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
DECLARE
  reader uuid := ranking_reader_enrollment(target);
  since  timestamptz;
  own    integer;
  many   integer;
BEGIN
  IF reader IS NULL THEN
    RETURN;
  END IF;
  SELECT x.confirmed_at INTO since FROM event_result x WHERE x.event_id = target;
  SELECT f.rank INTO own FROM final_rank f WHERE f.event_id = target AND f.enrollment_id = reader;
  -- Places are written once, from 1 on and without a gap: the last one says how many there are.
  SELECT max(f.rank) INTO many FROM final_rank f WHERE f.event_id = target;
  RETURN QUERY
    SELECT f.rank, f.enrollment_id, CASE WHEN shown.v THEN p.username END, CASE WHEN shown.v THEN p.avatar END,
           CASE WHEN shown.v THEN jsonb_build_object('character', item_json(eq.character_id),
                                                     'frame', item_json(eq.frame_id),
                                                     'title', item_json(eq.title_id)) END,
           (SELECT coalesce(max(l.level), 1)::smallint FROM player_xp x JOIN xp_level l ON l.xp_from <= x.xp
            WHERE x.player_id = p.id),
           coalesce(w.score, n.score - later.points), many
    FROM final_rank f
    JOIN enrollment n ON n.id = f.enrollment_id
    JOIN player p ON p.id = n.player_id
    LEFT JOIN player_equipment eq ON eq.player_id = p.id
    LEFT JOIN result_place w ON w.event_id = f.event_id AND w.enrollment_id = f.enrollment_id
    -- An account that was deleted since has no name any more; one the reader blocked is not shown.
    CROSS JOIN LATERAL (SELECT p.username IS NOT NULL AND NOT blocked_by_me(p.id) AS v) shown
    CROSS JOIN LATERAL (SELECT coalesce(sum(l.score_delta), 0)::bigint AS points FROM ledger_entry l
                        WHERE l.enrollment_id = f.enrollment_id AND l.created_at > since) later
    WHERE f.event_id = target AND (f.rank <= least(greatest(size, 0), 100) OR f.rank IN (own - 1, own))
    ORDER BY f.rank;
END $$;
REVOKE ALL ON FUNCTION ranking_kept(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ranking_kept(uuid, integer) TO questify_app;
