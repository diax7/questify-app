-- Analytics (FR-1201): the curve of who joined keeps its hours for a span of up to seven days, as the curve of what was
-- done does (0222), so that both are drawn over the same hours; then by day up to 90 days, else by week. Nothing else
-- changes in the function of 0102.
SET LOCAL lock_timeout = '10s';

CREATE OR REPLACE FUNCTION analytics_participation(target_event uuid) RETURNS jsonb
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev event := award_event_of(target_event);
  members record;
  unit text;
  series jsonb;
  returning_players integer;
  idle integer;
  active_players integer;
BEGIN
  WITH removed AS MATERIALIZED (
    SELECT x.completion_id FROM ledger_note t JOIN ledger_entry x ON x.id = t.entry_id
    WHERE t.event_id = ev.id AND t.bulk_id IS NULL AND x.kind = 'removal' AND x.completion_id IS NOT NULL)
  SELECT count(*)::integer INTO idle
  FROM (SELECT DISTINCT c.enrollment_id FROM quest_completion c
        WHERE c.id IN (SELECT r.completion_id FROM removed r)) g
  JOIN enrollment m ON m.id = g.enrollment_id AND m.status NOT IN ('pending', 'declined')
  WHERE NOT EXISTS (SELECT 1 FROM quest_completion o WHERE o.enrollment_id = g.enrollment_id
                    AND o.id NOT IN (SELECT r.completion_id FROM removed r));

  SELECT count(*)::integer AS joined,
         count(*) FILTER (WHERE EXISTS (
           SELECT 1 FROM quest_completion c WHERE c.enrollment_id = n.id))::integer AS active,
         min(n.joined_at) AS first_at, max(n.joined_at) AS last_at,
         bool_or(n.joined_via = 'rehearsal') AS rehearsal,
         jsonb_build_object(
           'code', count(*) FILTER (WHERE n.joined_via = 'code'),
           'qr', count(*) FILTER (WHERE n.joined_via = 'qr'),
           'link', count(*) FILTER (WHERE n.joined_via = 'link'),
           'public_list', count(*) FILTER (WHERE n.joined_via = 'public_list'),
           'invite', count(*) FILTER (WHERE n.joined_via = 'invite'),
           'operator', count(*) FILTER (WHERE n.joined_via = 'operator'),
           'rehearsal', count(*) FILTER (WHERE n.joined_via = 'rehearsal'),
           'other', count(*) FILTER (WHERE n.joined_via IS NULL)) AS sources
  INTO members
  FROM enrollment n WHERE n.event_id = ev.id AND n.status NOT IN ('pending', 'declined');

  unit := CASE WHEN members.last_at - members.first_at <= interval '7 days' THEN 'hour'
               WHEN members.last_at - members.first_at <= interval '90 days' THEN 'day'
               ELSE 'week' END;
  SELECT coalesce(jsonb_agg(jsonb_build_object('at', to_char(b.bucket, 'YYYY-MM-DD"T"HH24:MI'), 'joined', b.total)
                            ORDER BY b.bucket), '[]'::jsonb)
  INTO series
  FROM (SELECT g.bucket, (sum(g.members) OVER (ORDER BY g.bucket))::integer AS total
        FROM (SELECT date_trunc(unit, n.joined_at AT TIME ZONE ev.timezone) AS bucket, count(*) AS members
              FROM enrollment n WHERE n.event_id = ev.id AND n.status NOT IN ('pending', 'declined')
              GROUP BY 1) g) b;

  SELECT count(*)::integer INTO returning_players
  FROM (SELECT d.enrollment_id FROM event_streak_day d WHERE d.event_id = ev.id
        GROUP BY d.enrollment_id HAVING count(*) >= 2) r;

  active_players := members.active - idle;
  RETURN jsonb_build_object(
    'joined', members.joined,
    'active', active_players,
    'activation', CASE WHEN members.joined = 0 THEN NULL
      ELSE round(100.0 * active_players / members.joined)::integer END,
    'returning', returning_players,
    'rehearsal', coalesce(members.rehearsal, false),
    'unit', unit,
    'series', series,
    'sources', members.sources);
END $$;
