-- A player's own place says the points of the player directly before (FR-606, ADR-052), so that a step far down the
-- stairs can say what is still missing to the next place. Equal points count too: whoever reached them first stands
-- before. The first one, and somebody without a place, has nobody there: null. The copy in Redis says the same; these
-- two are the reads without it, for the whole event and for today. Each reads the board once.
SET LOCAL lock_timeout = '10s';

DROP FUNCTION ranking_position(uuid);
CREATE FUNCTION ranking_position(target uuid)
RETURNS TABLE(enrollment_id uuid, place bigint, total bigint, next_score bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
DECLARE
  reader uuid := ranking_reader_enrollment(target);
BEGIN
  IF reader IS NULL THEN
    RETURN;
  END IF;
  RETURN QUERY
    WITH board AS MATERIALIZED (
      SELECT r.id, r.score, r.score_version FROM ranked_enrollments(target) r WHERE r.ranked
    ), ahead AS (
      SELECT b.score FROM board b JOIN board mine ON mine.id = reader
      WHERE b.score > mine.score OR (b.score = mine.score AND b.score_version < mine.score_version)
    )
    SELECT reader,
           CASE WHEN EXISTS (SELECT 1 FROM board b WHERE b.id = reader) THEN (SELECT count(*) + 1 FROM ahead) END,
           (SELECT count(*) FROM board),
           (SELECT min(a.score) FROM ahead a);
END $$;
REVOKE ALL ON FUNCTION ranking_position(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ranking_position(uuid) TO questify_app;

DROP FUNCTION ranking_day_position(uuid);
CREATE FUNCTION ranking_day_position(target uuid)
RETURNS TABLE(enrollment_id uuid, place bigint, total bigint, next_score bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
DECLARE
  reader uuid := ranking_reader_enrollment(target);
BEGIN
  IF reader IS NULL THEN
    RETURN;
  END IF;
  RETURN QUERY
    WITH board AS MATERIALIZED (
      SELECT r.id, r.score, r.score_version
      FROM event ev, LATERAL ranked_day(target, event_day(now(), ev)) r
      WHERE ev.id = target AND r.ranked
    ), ahead AS (
      SELECT b.score FROM board b JOIN board mine ON mine.id = reader
      WHERE b.score > mine.score OR (b.score = mine.score AND b.score_version < mine.score_version)
    )
    SELECT reader,
           CASE WHEN EXISTS (SELECT 1 FROM board b WHERE b.id = reader) THEN (SELECT count(*) + 1 FROM ahead) END,
           (SELECT count(*) FROM board),
           (SELECT min(a.score) FROM ahead a);
END $$;
REVOKE ALL ON FUNCTION ranking_day_position(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ranking_day_position(uuid) TO questify_app;
