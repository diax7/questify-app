-- The logo on a stamp another player sees (order server-last, point T): the stamp names the logo's own id where anybody
-- may open the event's public card, and one anonymous door gives that picture. No table, column, index, trigger, policy
-- or table grant changes.
SET LOCAL lock_timeout = '10s';

-- ================================================================ which logo a stranger may see
-- A stamp strangers see (`public_stamp`: a public event that is over) of an event whose public card still opens
-- (`public_event_of`: neither a draft nor archived nor suspended). Null for any other, and for an event without a logo.
CREATE FUNCTION public_stamp_logo(e event) RETURNS uuid
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
BEGIN
  IF public_stamp(e) AND (public_event_of(e.join_code)).id = e.id AND event_brand_key(e, 'logo') IS NOT NULL THEN
    RETURN (e.config #>> '{branding,logo}')::uuid;
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public_stamp_logo(event) FROM PUBLIC;

-- As before with `logoId`, in PL/pgSQL now (docs/rules.md). Still no event id, join code, score or count of hidden
-- stamps.
CREATE OR REPLACE FUNCTION public_passport(who uuid) RETURNS jsonb
  LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
BEGIN
  RETURN (
    SELECT coalesce(jsonb_agg(s.stamp ORDER BY s.at DESC, s.id DESC), '[]'::jsonb) FROM (
      SELECT e.id, k.at, jsonb_build_object(
        'name', jsonb_build_object('ar', coalesce(e.name_ar, e.name_en), 'en', coalesce(e.name_en, e.name_ar)),
        'date', to_char(k.at AT TIME ZONE e.timezone, 'YYYY-MM-DD'),
        'city', CASE WHEN c.id IS NOT NULL THEN jsonb_build_object('ar', c.name_ar, 'en', c.name_en) END,
        'rank', CASE WHEN r.revealed_at IS NOT NULL THEN f.rank END,
        'logoId', public_stamp_logo(e)) AS stamp
      FROM (SELECT DISTINCT s.enrollment_id, s.event_id FROM standing_credits(who) s) p
      JOIN event e ON e.id = p.event_id
      LEFT JOIN city c ON c.id = e.city_id
      LEFT JOIN event_result r ON r.event_id = e.id
      LEFT JOIN final_rank f ON f.event_id = e.id AND f.enrollment_id = p.enrollment_id
      CROSS JOIN LATERAL (SELECT coalesce(e.starts_at, e.created_at) AS at) k
      WHERE public_stamp(e)
      ORDER BY k.at DESC, e.id DESC
      LIMIT 50
    ) s);
END $$;

-- ================================================================ the anonymous door behind the id
-- The stored logo's key by the picture's id, only while a stranger's stamp shows this very picture. Null for every
-- other id: another picture of the event, a logo it has replaced, an event that is not public, not over, or whose card
-- is closed.
CREATE FUNCTION public_stamp_logo_key(image uuid) RETURNS text
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  found text;
BEGIN
  SELECT m.key INTO found
  FROM media_object m JOIN event e ON e.id = m.event_id
  WHERE m.id = image AND m.purpose = 'logo' AND public_stamp_logo(e) = image;
  RETURN found;
END $$;
REVOKE ALL ON FUNCTION public_stamp_logo_key(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_stamp_logo_key(uuid) TO questify_app;
