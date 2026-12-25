-- The event over time for its team: finished quests and the players who finished them, per hour or per day (OD-59,
-- FR-1201; plan docs/plans/2026-12-24-console-server.md, section 4). One new function; no table, index, trigger, policy
-- or table grant changes.
--
-- `analytics_activity(event)` is the fourth door of the analytics (0102) and works as the other three: `award_event_of`
-- first (AN404 for another organizer's event, or one outside an editor's limit), then counts only. A completion whose
-- award the team removed does not count. An hour or a day with nothing is there as a zero, so a chart never draws a line
-- across a night. `at` is in the event's own zone. The event's first and last finish decide the step: hours for up to
-- seven days, days beyond; the newest 400 steps are answered.
--
-- It reads `quest_completion_event_recent_idx` (0096) for the event and the team's removals through
-- `ledger_note_event_idx`, never the points record. Deny by default: for the API's role alone.
SET LOCAL lock_timeout = '10s';

CREATE FUNCTION analytics_activity(target_event uuid) RETURNS jsonb
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev       event := award_event_of(target_event);
  first_at timestamptz;
  last_at  timestamptz;
  unit     text;
  step     interval;
  since    timestamp;
  upto     timestamp;
  series   jsonb;
BEGIN
  SELECT min(c.created_at), max(c.created_at) INTO first_at, last_at FROM quest_completion c WHERE c.event_id = ev.id;
  IF first_at IS NULL THEN
    RETURN jsonb_build_object('unit', 'hour', 'series', '[]'::jsonb);
  END IF;
  unit := CASE WHEN last_at - first_at <= interval '7 days' THEN 'hour' ELSE 'day' END;
  step := CASE unit WHEN 'hour' THEN interval '1 hour' ELSE interval '1 day' END;
  upto := date_trunc(unit, last_at AT TIME ZONE ev.timezone);
  since := greatest(date_trunc(unit, first_at AT TIME ZONE ev.timezone), upto - 399 * step);
  WITH removed AS MATERIALIZED (
    SELECT x.completion_id FROM ledger_note t JOIN ledger_entry x ON x.id = t.entry_id
    WHERE t.event_id = ev.id AND t.bulk_id IS NULL AND x.kind = 'removal' AND x.completion_id IS NOT NULL
  ), counted AS (
    SELECT date_trunc(unit, c.created_at AT TIME ZONE ev.timezone) AS bucket, count(*)::integer AS completions,
           count(DISTINCT c.enrollment_id)::integer AS players
    FROM quest_completion c
    WHERE c.event_id = ev.id AND c.created_at >= since AT TIME ZONE ev.timezone
      AND c.id NOT IN (SELECT r.completion_id FROM removed r)
    GROUP BY 1
  )
  SELECT jsonb_agg(jsonb_build_object('at', to_char(b.bucket, 'YYYY-MM-DD"T"HH24:MI'),
                                      'completions', coalesce(n.completions, 0), 'players', coalesce(n.players, 0))
                   ORDER BY b.bucket) INTO series
  FROM generate_series(since, upto, step) AS b(bucket) LEFT JOIN counted n ON n.bucket = b.bucket;
  RETURN jsonb_build_object('unit', unit, 'series', series);
END $$;
REVOKE ALL ON FUNCTION analytics_activity(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION analytics_activity(uuid) TO questify_app;
