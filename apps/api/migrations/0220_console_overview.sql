-- The console's first page and the admins' own log (plan docs/plans/2026-12-24-console-server.md, section 1; audit
-- findings CP26 and C-08). Two new doors and one index; no table, trigger, policy or table grant changes.
--
-- 1. `console_queues()` answers how much waits in each of Questify's queues and since when: the same rows each queue's
--    own page lists. `console_live()` answers the events that are live now, the busiest hour first. Counts, times and
--    names of events and organizers only: never a player, a reporter, a text or an admin. They are doors because the
--    reports, tickets, flags and invitation tables have no grant for the API, and because the App Review demo, which is
--    left out as `console_numbers` leaves it out, is known only here.
-- 2. `audit_log_admin_idx` holds what admins did: their own entries, and those they made inside an organizer's event
--    through a support grant, which are stored as `staff` with the grant's id.
--
-- Deny by default: both doors are closed to PUBLIC here and ask `console_admin()` before anything else.
SET LOCAL lock_timeout = '10s';

CREATE FUNCTION console_queues() RETURNS jsonb
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM console_admin();
  RETURN jsonb_build_object(
    'activation', (SELECT jsonb_build_object('count', count(*), 'oldestAt', min(r.requested_at))
                   FROM event_activation_request r WHERE r.state = 'pending'),
    'features', (SELECT jsonb_build_object('count', count(*), 'oldestAt', min(r.requested_at))
                 FROM feature_request r
                 WHERE r.status = 'open'
                   AND NOT EXISTS (SELECT 1 FROM event_entitlement x
                                   WHERE x.event_id = r.event_id AND x.feature = r.feature)),
    'invitations', (SELECT jsonb_build_object('count', count(*), 'oldestAt', min(c.requested_at))
                    FROM invitation_campaign c WHERE c.state = 'requested'),
    'reports', (SELECT jsonb_build_object('count', count(*), 'oldestAt', min(g.oldest),
                                          'urgent', count(*) FILTER (WHERE g.urgent))
                FROM (SELECT min(r.created_at) AS oldest, bool_or(r.urgent) AS urgent
                      FROM content_report r WHERE r.status = 'open' GROUP BY r.target_kind, r.target_id) g),
    'flags', (SELECT jsonb_build_object('count', count(*), 'oldestAt', min(f.raised_at))
              FROM flag f WHERE f.status = 'open'),
    'tickets', (SELECT jsonb_build_object('count', count(*), 'oldestAt', min(t.created_at))
                FROM ticket t WHERE t.queue = 'questify' AND t.status = 'open'));
END $$;
REVOKE ALL ON FUNCTION console_queues() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION console_queues() TO questify_app;

-- A suspended event is not running, so it is not here. An hour's entries are counted up to 100,001, as `console_health`
-- counts them; the seats of an event are counted only for the eight events that are answered.
CREATE FUNCTION console_live() RETURNS jsonb
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  demo   uuid;
  answer jsonb;
BEGIN
  PERFORM console_admin();
  SELECT d.organizer_id INTO demo FROM review_demo d;
  WITH running AS MATERIALIZED (
    SELECT e.id, e.name_ar, e.name_en, e.organizer_id, o.name AS organizer, e.player_limit, e.ends_at,
           (SELECT count(*) FROM (SELECT 1 FROM ledger_entry n
                                  WHERE n.event_id = e.id AND n.created_at >= now() - interval '1 hour'
                                  LIMIT 100001) c)::integer AS entries
    FROM event e JOIN organizer o ON o.id = e.organizer_id
    WHERE e.status IN ('scheduled', 'live') AND event_status_now(e.status, e.starts_at, e.ends_at) = 'live'
      AND NOT event_suspended(e.id) AND e.organizer_id IS DISTINCT FROM demo)
  SELECT jsonb_build_object(
           'liveTotal', (SELECT count(*) FROM running),
           'live', coalesce(jsonb_agg(jsonb_build_object(
             'id', t.id, 'name', jsonb_build_object('ar', t.name_ar, 'en', t.name_en),
             'organizer', jsonb_build_object('id', t.organizer_id, 'name', t.organizer),
             'players', event_seats(t.id), 'limit', t.player_limit, 'entriesHour', t.entries, 'endsAt', t.ends_at)
             ORDER BY t.entries DESC, t.ends_at, t.id), '[]'::jsonb))
  INTO answer
  FROM (SELECT r.* FROM running r ORDER BY r.entries DESC, r.ends_at, r.id LIMIT 8) t;
  RETURN answer;
END $$;
REVOKE ALL ON FUNCTION console_live() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION console_live() TO questify_app;

-- Last in the file: building it stops every writer of `audit_log` until this commits (docs/RUNBOOK.md, 0220).
CREATE INDEX audit_log_admin_idx ON audit_log (id DESC)
  WHERE actor_type = 'admin' OR support_grant_id IS NOT NULL;
