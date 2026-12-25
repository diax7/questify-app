-- A cheers moment keeps a running total (T-509, ADR-377; finish program area J1).
--
-- The Cheers scene counted the whole moment on every read, which is every 2 seconds for each API process: 0.04 s of the
-- database's processor for 100,000 cheers and 0.44 s for a million. No index helps, because the newest rows are not
-- vacuumed yet and the planner reads the whole table. Now the lifecycle tick adds the settled cheers to the moment's
-- own row, and the scene counts only what came after them: about a minute's worth, however long it runs. When the
-- tick does not run the scene is slower, never wrong.
--
-- Two columns with a constant default (no table is rewritten), one new job, and the scene's function with the same
-- signature and answer: an API started before this file keeps working. Rollback: restate screen_cheers from 0090.
SET LOCAL lock_timeout = '10s';

-- `counted` holds the number of each reaction among the moment's cheers up to the number `counted_to`. The total stands
-- only while that very cheer is still there. Whatever clears a moment's cheers (the next start, the rehearsal wipe, the
-- purge) therefore clears the total with it, without having to know about it.
ALTER TABLE cheers_moment
  ADD COLUMN counted_to bigint NOT NULL DEFAULT 0,
  ADD COLUMN counted jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(counted) = 'object');

-- How many of each reaction the moment has, up to the cheer numbered `upto`. Internal.
CREATE FUNCTION cheers_totals(moment cheers_moment, upto bigint) RETURNS jsonb
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
DECLARE
  standing boolean;
  totals   jsonb;
BEGIN
  SELECT EXISTS (SELECT 1 FROM cheer c WHERE c.id = moment.counted_to AND c.event_id = moment.event_id) INTO standing;
  IF NOT standing THEN
    moment.counted_to := 0;
    moment.counted := '{}';
  END IF;
  SELECT jsonb_object_agg(r.reaction, coalesce((moment.counted ->> r.reaction)::bigint, 0) + coalesce(n.sent, 0))
    INTO totals
  FROM unnest(cheers_reactions()) AS r(reaction)
  LEFT JOIN (SELECT c.reaction, count(*) AS sent FROM cheer c
             WHERE c.event_id = moment.event_id AND c.id > moment.counted_to AND c.id <= upto
             GROUP BY c.reaction) n ON n.reaction = r.reaction;
  RETURN totals;
END $$;
REVOKE ALL ON FUNCTION cheers_totals(cheers_moment, bigint) FROM PUBLIC;

-- Adds the settled cheers of every live moment to its total; answers how many totals moved. Settled is half a minute
-- old: a cheer takes its number before it is committed, so one still under way can appear below a newer one, and
-- no request takes that long. Any number of runs at once are harmless: a moment that another run holds is left to it.
-- Reads across organizers on purpose (a timed job, rules.md).
CREATE FUNCTION cheers_add_up() RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  moment  cheers_moment;
  settled bigint;
  moved   integer := 0;
BEGIN
  FOR moment IN
    SELECT m.* FROM cheers_moment m WHERE m.ends_at > now() ORDER BY m.event_id FOR UPDATE SKIP LOCKED
  LOOP
    SELECT c.id INTO settled FROM cheer c
    WHERE c.event_id = moment.event_id AND c.created_at < now() - interval '30 seconds'
    ORDER BY c.id DESC LIMIT 1;
    CONTINUE WHEN settled IS NULL OR settled = moment.counted_to;
    UPDATE cheers_moment m SET counted_to = settled, counted = cheers_totals(moment, settled)
    WHERE m.event_id = moment.event_id;
    moved := moved + 1;
  END LOOP;
  RETURN moved;
END $$;
REVOKE ALL ON FUNCTION cheers_add_up() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION cheers_add_up() TO questify_app;

-- The Cheers scene as in 0090; only `totals` changed, from a count of the whole moment to `cheers_totals`.
CREATE OR REPLACE FUNCTION screen_cheers() RETURNS jsonb
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev     event := screen_event();
  shut   text := CASE WHEN event_status_now(ev.status, ev.starts_at, ev.ends_at) = 'archived' THEN 'event_ended'
                      WHEN NOT big_screen_on(ev) THEN 'feature_off' END;
  ending timestamptz;
  moment cheers_moment;
BEGIN
  IF shut IS NOT NULL THEN
    RETURN jsonb_build_object('shut', shut);
  END IF;
  ending := cheers_live_until(ev);
  IF ending IS NULL THEN
    RETURN jsonb_build_object('shut', NULL, 'cheers', NULL);
  END IF;
  SELECT m.* INTO moment FROM cheers_moment m WHERE m.event_id = ev.id;
  RETURN jsonb_build_object('shut', NULL, 'cheers', jsonb_build_object(
    'endsAt', ending,
    'totals', cheers_totals(moment, 9223372036854775807),
    'recent', coalesce((SELECT jsonb_agg(jsonb_build_object('seq', k.id, 'reaction', k.reaction) ORDER BY k.id)
                        FROM (SELECT c.id, c.reaction FROM cheer c WHERE c.event_id = ev.id
                              ORDER BY c.id DESC LIMIT 40) k), '[]'::jsonb)));
END $$;
