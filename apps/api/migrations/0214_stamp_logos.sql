-- A passport stamp's logo (FR-709; plan docs/plans/2026-12-24-player-server.md section 7). The list of a player's events says
-- whether each has a logo to show, and one door gives the key of that logo and of nothing else of the event.
--
-- The stamp is the player's own, so its logo stays after they left the event and after it was archived; not while the event
-- is suspended. The door opens for exactly the seats the list shows. The public passport is as it was: no logo, no event id.

-- The stored logo the event's branding names, while the event may be shown; null for none.
CREATE FUNCTION stamp_logo_key(ev event) RETURNS text
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
BEGIN
  IF event_suspended(ev.id) THEN
    RETURN NULL;
  END IF;
  RETURN event_brand_key(ev, 'logo');
END $$;
REVOKE ALL ON FUNCTION stamp_logo_key(event) FROM PUBLIC;

-- The key of the logo on the calling player's own stamp of this event. Null, for every reason alike: not signed in, no
-- active account, no seat, a seat the list does not show, a suspended event, no logo.
CREATE FUNCTION own_stamp_logo_key(target_event uuid) RETURNS text
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  found text;
BEGIN
  SELECT stamp_logo_key(e) INTO found
  FROM enrollment n JOIN event e ON e.id = n.event_id
  WHERE n.player_id = profile_player() AND n.event_id = target_event
    AND n.status NOT IN ('pending', 'declined') AND n.joined_via IS DISTINCT FROM 'rehearsal';
  RETURN found;
END $$;
REVOKE ALL ON FUNCTION own_stamp_logo_key(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION own_stamp_logo_key(uuid) TO questify_app;

-- As 0065 with `logo` as a new last column, and in PL/pgSQL so that its plan is kept (docs/rules.md, ADR-670). A new column
-- needs a new function; the API reads the columns by name, so the version before this one keeps working.
DROP FUNCTION own_events(boolean, timestamptz, uuid, integer);
CREATE FUNCTION own_events(only_played boolean, before_at timestamptz, before_event uuid, page_size integer)
  RETURNS TABLE (event_id uuid, name jsonb, local_date text, starts_at timestamptz, ends_at timestamptz, timezone text,
                 city jsonb, event_status text, member_status text, score bigint, played boolean, rank integer,
                 rank_state text, is_public boolean, sort_at timestamptz, logo boolean)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  WITH me AS MATERIALIZED (SELECT profile_player() AS id),
  credited AS MATERIALIZED (SELECT DISTINCT s.enrollment_id FROM me CROSS JOIN LATERAL standing_credits(me.id) s)
  SELECT e.id, jsonb_build_object('ar', coalesce(e.name_ar, e.name_en), 'en', coalesce(e.name_en, e.name_ar)),
         to_char(k.at AT TIME ZONE e.timezone, 'YYYY-MM-DD'), e.starts_at, e.ends_at, e.timezone,
         CASE WHEN c.id IS NOT NULL THEN jsonb_build_object('ar', c.name_ar, 'en', c.name_en) END,
         st.now, n.status, n.score, p.enrollment_id IS NOT NULL,
         CASE WHEN r.revealed_at IS NOT NULL THEN f.rank END,
         CASE WHEN st.now NOT IN ('ended', 'archived') THEN 'live'
              WHEN r.revealed_at IS NULL THEN 'pending'
              WHEN f.rank IS NULL THEN 'unranked'
              ELSE 'final' END,
         p.enrollment_id IS NOT NULL AND public_stamp(e), k.at, stamp_logo_key(e) IS NOT NULL
  FROM me JOIN enrollment n ON n.player_id = me.id JOIN event e ON e.id = n.event_id
  LEFT JOIN credited p ON p.enrollment_id = n.id
  LEFT JOIN city c ON c.id = e.city_id
  LEFT JOIN event_result r ON r.event_id = e.id
  LEFT JOIN final_rank f ON f.event_id = e.id AND f.enrollment_id = n.id
  CROSS JOIN LATERAL (SELECT coalesce(e.starts_at, e.created_at) AS at) k
  CROSS JOIN LATERAL (SELECT event_status_now(e.status, e.starts_at, e.ends_at) AS now) st
  WHERE n.status NOT IN ('pending', 'declined') AND n.joined_via IS DISTINCT FROM 'rehearsal'
    AND (NOT coalesce(only_played, false) OR p.enrollment_id IS NOT NULL)
    AND (before_at IS NULL OR (k.at, e.id) < (before_at, before_event))
  ORDER BY k.at DESC, e.id DESC
  LIMIT least(greatest(coalesce(page_size, 21), 1), 51);
END $$;
REVOKE ALL ON FUNCTION own_events(boolean, timestamptz, uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION own_events(boolean, timestamptz, uuid, integer) TO questify_app;
